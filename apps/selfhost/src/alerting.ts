/**
 * Self-hosted alerting scheduler: replaces the Cloudflare cron triggers of apps/alerting AND
 * apps/pollers (upstream #3327 moved the third-party integration pollers out of alerting).
 * Every cron of each schedule fires that worker's `runScheduled(cron, lane, …)` (unmodified) for each
 * lane, lanes in parallel, each bounded by its schedule's deadline. A lane still running when its next
 * fire comes is skipped (no overlap). /health reports the last fire per worker and cron.
 */
import { Array as A, Cause, Duration, Effect, Option, Record as Rec } from "effect"
import * as Config from "effect/Config"
import { ALERTING_SCHEDULE } from "../../alerting/src/schedule"
import { POLLERS_SCHEDULE } from "../../pollers/src/schedule"
import { selfhostEnv, selfhostStatusBindings } from "./ports"
import { ensureStatusSchema, statusDb } from "./status-store"
import { cronMatches } from "./cron"

// Boot-time env through Config: absent reads as null, a malformed PORT fails the boot.
const envString = (name: string) => Option.getOrNull(Effect.runSync(Config.option(Config.String(name))))
const env = selfhostEnv()
// PATCHES #9: publish status pages into the Postgres store the status server reads.
const statusBindings = selfhostStatusBindings()
const pgUrl = envString("MAPLE_PG_URL")
if (statusBindings !== null && pgUrl !== null) await ensureStatusSchema(statusDb(pgUrl))
const statusPages = statusBindings === null ? Option.none() : Option.some(statusBindings)
const running = new Set<string>()
const lastFire: Record<string, { at: string; lanes: Record<string, string> }> = {}

type Schedule = Readonly<Record<string, { readonly lanes: ReadonlyArray<string>; readonly deadline: string }>>
type Worker = Readonly<{
	schedule: Schedule
	run: (cron: string, lane: string) => Promise<Effect.Effect<unknown, unknown>>
}>

const alertingModule = import("../../alerting/src/scheduled")
const pollersModule = import("../../pollers/src/scheduled")

/** Each Cloudflare worker whose crons this process stands in for; no email sender self-hosted. */
const WORKERS: Readonly<Record<"alerting" | "pollers", Worker>> = {
	alerting: {
		schedule: ALERTING_SCHEDULE,
		run: async (cron, lane) =>
			(await alertingModule).runScheduled(cron, lane, env, Option.none(), undefined as any, statusPages) as any,
	},
	pollers: {
		schedule: POLLERS_SCHEDULE,
		run: async (cron, lane) => (await pollersModule).runScheduled(cron, lane, env, Option.none()) as any,
	},
}
type WorkerName = keyof typeof WORKERS

const fire = async (worker: WorkerName, cron: string, at: Date) => {
	const { schedule, run } = WORKERS[worker]
	const entry = schedule[cron]
	if (entry === undefined) return
	const deadline = entry.deadline
	const record = (lastFire[`${worker} ${cron}`] = { at: at.toISOString(), lanes: {} as Record<string, string> })
	await Promise.all(
		entry.lanes.map(async (lane) => {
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
	for (const worker of Rec.keys(WORKERS)) {
		for (const cron of Rec.keys(WORKERS[worker].schedule)) {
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
	port: Option.getOrElse(Effect.runSync(Config.option(Config.Int("PORT"))), () => 3480),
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
Effect.runSync(
	Effect.logInfo(
		`maple-alerting (selfhost) scheduler up; ${A.join(
			A.map(Rec.keys(WORKERS), (w) => `${w}: ${A.join(Rec.keys(WORKERS[w].schedule), " | ")}`),
			"; ",
		)}`,
	),
)
