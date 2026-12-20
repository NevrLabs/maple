/**
 * Self-hosted alerting scheduler: replaces the Cloudflare cron triggers of apps/alerting AND
 * apps/pollers (upstream #3327 moved the third-party integration pollers out of alerting).
 * Every cron of each schedule fires that worker's `runScheduled(cron, lane, …)` (unmodified) for each
 * lane, lanes in parallel, each bounded by its schedule's deadline. A lane still running when its next
 * fire comes is skipped (no overlap). /health reports the last fire per worker and cron.
 * PATCHES #40: the per-target jobs upstream #3542 moved onto Effect Cluster ride `cluster_reconcile`
 * every minute here, seeded by `./cluster-bridge.ts`.
 */
import { Cause, Duration, Effect, Option } from "effect"
import { ALERTING_SCHEDULE } from "../../alerting/src/schedule"
import { POLLERS_SCHEDULE } from "../../pollers/src/schedule"
import { selfhostEnv, selfhostStatusBindings } from "./ports"
import { ensureStatusSchema, statusDb } from "./status-store"
import { cronMatches } from "./cron"
import { alertingSeed, pollersSeed } from "./cluster-bridge"

const env = selfhostEnv()
// PATCHES #9: publish status pages into the Postgres store the status server reads.
const statusBindings = selfhostStatusBindings()
if (statusBindings !== null && process.env.MAPLE_PG_URL) await ensureStatusSchema(statusDb(process.env.MAPLE_PG_URL))
const statusPages = statusBindings === null ? Option.none() : Option.some(statusBindings)
const running = new Set<string>()
const lastFire: Record<string, { at: string; lanes: Record<string, string> }> = {}

type Schedule = Readonly<Record<string, { readonly lanes: ReadonlyArray<string>; readonly deadline: string }>>
type Worker = Readonly<{
	schedule: Schedule
	run: (cron: string, lane: string) => Promise<Effect.Effect<unknown, unknown, never>>
}>

const alertingModule = import("../../alerting/src/scheduled")
const pollersModule = import("../../pollers/src/scheduled")

// PATCHES #40: `cluster_reconcile` rides the minute tick here (seeded by the cron bridge), so it leaves
// the hourly fire it has upstream.
const MINUTE = "* * * * *"
const HOURLY = "0 * * * *"
const everyMinute = { ...ALERTING_SCHEDULE[MINUTE], lanes: [...ALERTING_SCHEDULE[MINUTE].lanes, "cluster_reconcile"] }
const hourlyAlerting = { ...ALERTING_SCHEDULE[HOURLY], lanes: ALERTING_SCHEDULE[HOURLY].lanes.filter((lane) => lane !== "cluster_reconcile") }
/** Each Cloudflare worker whose crons this process stands in for; no email sender self-hosted. */
const WORKERS: Readonly<Record<"alerting" | "pollers", Worker>> = {
	alerting: {
		schedule: { ...ALERTING_SCHEDULE, [MINUTE]: everyMinute, [HOURLY]: hourlyAlerting },
		run: async (cron, lane) =>
			(await alertingModule).runScheduled(
				cron === MINUTE ? HOURLY : cron,
				lane,
				env,
				Option.none(),
				undefined as any,
				statusPages,
				undefined,
				undefined,
				alertingSeed(
					{ env, email: Option.none(), statusPages, clusterWake: Option.none() },
					alertingModule,
				),
			) as any,
	},
	pollers: {
		schedule: {
			...POLLERS_SCHEDULE,
			[MINUTE]: { lanes: ["cluster_reconcile"], deadline: "110 seconds" },
			[HOURLY]: { ...POLLERS_SCHEDULE[HOURLY], lanes: POLLERS_SCHEDULE[HOURLY].lanes.filter((lane) => lane !== "cluster_reconcile") },
		},
		run: async (cron, lane) =>
			(await pollersModule).runScheduled(
				cron === MINUTE ? HOURLY : cron,
				lane,
				env,
				Option.none(),
				undefined,
				pollersSeed(env, pollersModule),
			) as any,
	},
}
type WorkerName = keyof typeof WORKERS

const fire = async (worker: WorkerName, cron: string, at: Date) => {
	const { schedule, run } = WORKERS[worker]
	const deadline = schedule[cron]!.deadline
	const record = (lastFire[`${worker} ${cron}`] = { at: at.toISOString(), lanes: {} as Record<string, string> })
	await Promise.all(
		schedule[cron]!.lanes.map(async (lane) => {
			const key = `${worker}|${cron}|${lane}`
			if (running.has(key)) {
				record.lanes[lane] = "skipped-overlap"
				return
			}
			running.add(key)
			const started = Date.now()
			try {
				await Effect.runPromise(
					(await run(cron, lane)).pipe(
						Effect.timeout(Duration.fromInputUnsafe(deadline as Duration.Input)),
						Effect.catchCause((cause) =>
							Cause.hasInterruptsOnly(cause)
								? Effect.void
								: Effect.logError("Alerting scheduled run failed", cause).pipe(
										Effect.annotateLogs({ "maple.alerting.cron": cron, "maple.alerting.lane": lane, "maple.scheduler.worker": worker }),
									),
						),
						Effect.withSpan("alerting.lane", {
							attributes: {
								"maple.alerting.cron": cron,
								"maple.alerting.lane": lane,
								"maple.alerting.dispatch": "selfhost",
								"maple.scheduler.worker": worker,
							},
						}),
					) as Effect.Effect<unknown, never, never>,
				)
				record.lanes[lane] = `ok ${Date.now() - started}ms`
			} catch (error) {
				record.lanes[lane] = `error ${String(error).slice(0, 120)}`
			} finally {
				running.delete(key)
			}
		}),
	)
}

const tick = () => {
	const now = new Date()
	now.setUTCSeconds(0, 0)
	for (const worker of Object.keys(WORKERS) as WorkerName[]) {
		for (const cron of Object.keys(WORKERS[worker].schedule)) {
			if (cronMatches(cron, now)) void fire(worker, cron, now)
		}
	}
}

// Align to the top of each minute.
const msToNextMinute = 60_000 - (Date.now() % 60_000)
setTimeout(() => {
	tick()
	setInterval(tick, 60_000)
}, msToNextMinute + 500)

Bun.serve({
	port: Number(process.env.PORT ?? 3480),
	hostname: "0.0.0.0",
	fetch(req) {
		const url = new URL(req.url)
		if (url.pathname === "/health") return Response.json({ ok: true, running: [...running], lastFire })
		// Manual trigger for verification: POST /fire?cron=* * * * *[&worker=pollers]
		if (url.pathname === "/fire" && req.method === "POST") {
			const worker = (url.searchParams.get("worker") ?? "alerting") as WorkerName
			const cron = url.searchParams.get("cron")
			if (!(worker in WORKERS) || !cron || !(cron in WORKERS[worker].schedule)) {
				return new Response("unknown worker or cron", { status: 400 })
			}
			void fire(worker, cron, new Date())
			return new Response("fired", { status: 202 })
		}
		return new Response("not found", { status: 404 })
	},
})
console.log(
	`maple-alerting (selfhost) scheduler up; ${(Object.keys(WORKERS) as WorkerName[])
		.map((w) => `${w}: ${Object.keys(WORKERS[w].schedule).join(" | ")}`)
		.join("; ")}`,
)
