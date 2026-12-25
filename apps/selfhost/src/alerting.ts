/**
 * Self-hosted alerting scheduler: replaces the Cloudflare cron triggers of apps/alerting AND
 * apps/pollers (upstream #3327 moved the third-party integration pollers out of alerting).
 * Every cron of each schedule fires that worker's `runScheduled(cron, lane, …)` (unmodified) for each
 * lane, lanes in parallel, each bounded by its schedule's deadline. A lane still running when its next
 * fire comes is skipped (no overlap). /health reports the last fire per worker and cron.
 * PATCHES #40: the per-target jobs upstream #3542 moved onto Effect Cluster ride `cluster_reconcile`
 * every minute here, seeded by `./cluster-bridge.ts`; the schedules and the cron each lane is handed
 * upstream live there too, and the workers themselves in `./workers.ts`, where a test fires them.
 */
import {
	Array as A,
	Cause,
	Clock,
	DateTime,
	Duration,
	Effect,
	Number as Num,
	Option,
	Record as Rec,
	String as S,
} from "effect"
import { pgUrlOf, selfhostEnv, selfhostStatusBindings } from "./ports"
import { ensureStatusSchema, statusDb } from "./status-store"
import { cronMatches } from "./cron"
import { makeWorkers } from "./workers"

const env = selfhostEnv()
// PATCHES #9: publish status pages into the Postgres store the status server reads.
const statusBindings = selfhostStatusBindings()
const pgUrl = pgUrlOf(env)
if (statusBindings !== null && Option.isSome(pgUrl)) await ensureStatusSchema(statusDb(pgUrl.value))
const running = new Set<string>()
/** One fire of a cron as /health reports it: when, and how each lane ended. */
type Fire = { at: string; lanes: Record<string, string> }
const lastFire: Record<string, Fire> = {}

const WORKERS = makeWorkers(
	env,
	statusBindings === null ? Option.none() : Option.some(statusBindings),
	import("../../alerting/src/scheduled"),
	import("../../pollers/src/scheduled"),
)
type WorkerName = keyof typeof WORKERS

const fire = async (worker: WorkerName, cron: string, at: Date) => {
	const { schedule, run } = WORKERS[worker]
	const { deadline, lanes } = schedule[cron]
	const record: Fire = { at: at.toISOString(), lanes: {} }
	lastFire[`${worker} ${cron}`] = record
	await Promise.all(
		A.map(lanes, async (lane) => {
			const key = `${worker}|${cron}|${lane}`
			if (running.has(key)) {
				record.lanes[lane] = "skipped-overlap"
				return
			}
			running.add(key)
			const started = DateTime.nowUnsafe().epochMilliseconds
			// `run` heads the chain: a module that fails to load must be recorded and must free the key too.
			await run(cron, lane)
				.then((effect) =>
					Effect.runPromise(
						effect.pipe(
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
						),
					),
				)
				.then(() => {
					record.lanes[lane] = `ok ${Num.subtract(DateTime.nowUnsafe().epochMilliseconds, started)}ms`
				})
				.catch((error: unknown) => {
					record.lanes[lane] = `error ${S.slice(String(error), 0, 120)}`
				})
				.finally(() => {
					running.delete(key)
				})
		}),
	)
}

const tick = () => {
	const now = DateTime.toDateUtc(DateTime.nowUnsafe())
	now.setUTCSeconds(0, 0)
	for (const worker of Rec.keys(WORKERS)) {
		for (const cron of Rec.keys(WORKERS[worker].schedule)) {
			if (cronMatches(cron, now)) void fire(worker, cron, now)
		}
	}
}

// Tick 500 ms into each minute, measured afresh every time so late timers cannot add up to a skipped minute.
// The loop never ends by itself. If a tick ever throws, exit so the container restarts: a dead loop behind a
// healthy /health would mean no alerts and no sign of it.
Effect.runCallback(
	Effect.forever(
		Effect.gen(function* () {
			const now = yield* Clock.currentTimeMillis
			const msToNextMinute = Num.subtract(60_000, Num.remainder(now, 60_000))
			yield* Effect.sleep(Num.sum(msToNextMinute, 500))
			tick()
		}),
	).pipe(Effect.tapCause((cause) => Effect.logFatal("Scheduler minute loop stopped", cause))),
	{ onExit: () => process.exit(1) },
)

Bun.serve({
	port: Number(env.PORT ?? 3480),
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
			void fire(worker, cron, DateTime.toDateUtc(DateTime.nowUnsafe()))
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
