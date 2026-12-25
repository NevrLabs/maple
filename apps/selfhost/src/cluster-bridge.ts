// NevrLabs selfhost: cron bridge for the work upstream #3542 moved off cron onto Effect Cluster.
import { Array as Arr, Cause, Clock, DateTime, Effect } from "effect"
import type { AlertingClusterTrigger, PollersClusterTrigger } from "@maple/backend-platform/cluster-wake"
import type { AlertingClusterEnvDeps } from "../../alerting/src/scheduled"
import type { PollersWorkerEnv } from "../../pollers/src/worker"
import { ALERTING_SCHEDULE } from "../../alerting/src/schedule"
import { POLLERS_SCHEDULE } from "../../pollers/src/schedule"
import { cronMatches } from "./cron"

/**
 * Upstream #3542 moved every per-target job (cost sync, the 13 integration pollers, Search Console,
 * alert flows, escalations, fix verification, alert deliveries, status-page custom domains, Smart
 * Alerts) off cron and onto Effect Cluster entities that exist only on Cloudflare. The selfhost has
 * no Cluster, so its scheduler fires upstream's `cluster_reconcile` lane every minute instead of
 * hourly: that lane lists every live target with its due time and hands the list to `seedCluster`,
 * and the seed here runs each due target through the same exported entry point its entity would
 * have called. No upstream file is modified; delete this file, its test, the two seed arguments and the
 * bridge's schedule entries in `workers.ts` when upstream ships a non-Cloudflare runner. PATCHES #40.
 */

/** The cron the bridge lane fires on here, and the one it belongs to upstream. */
export const MINUTE = "* * * * *"
export const HOURLY = "0 * * * *"
export const BRIDGE_LANE = "cluster_reconcile"

/**
 * The cron to hand upstream's `runScheduled` for a fire of `cron`: it takes a lane only when that lane
 * belongs to the cron it is given, so only the bridge lane (an hourly lane upstream, a stranger on the
 * minute schedule) changes crons. Every other lane keeps the cron it fired on.
 */
export const upstreamCron = (cron: string, lane: string): string =>
	cron === MINUTE && lane === BRIDGE_LANE ? HOURLY : cron

export type Schedule = Readonly<
	Record<string, { readonly lanes: ReadonlyArray<string>; readonly deadline: string }>
>

/**
 * The pollers' bridge fire stands in for lanes that had 110 seconds, 270 seconds, 10 minutes and 15
 * minutes (`POLLERS_SCHEDULE` at 89480bf567), so it takes the longest. Alerting's moved ticks all rode
 * 110-second lanes, so its minute fire keeps upstream's own budget.
 * ponytail: one bridge lane per worker, so a slow poller can hold up the rest of that fire; split it by
 * poller kind if that starves one.
 */
export const BRIDGE_DEADLINE = POLLERS_SCHEDULE[HOURLY].deadline

/** Alerting: upstream's minute lanes as they are, plus the bridge lane, which leaves the hourly fire. */
export const alertingSchedule = (): Schedule => ({
	...ALERTING_SCHEDULE,
	[MINUTE]: {
		...ALERTING_SCHEDULE[MINUTE],
		lanes: [...ALERTING_SCHEDULE[MINUTE].lanes, BRIDGE_LANE],
	},
	[HOURLY]: {
		...ALERTING_SCHEDULE[HOURLY],
		lanes: Arr.filter(ALERTING_SCHEDULE[HOURLY].lanes, (lane) => lane !== BRIDGE_LANE),
	},
})

/** Pollers: the bridge lane alone on the minute (#3542 left that schedule without a minute lane). */
export const pollersSchedule = (): Schedule => ({
	...POLLERS_SCHEDULE,
	[MINUTE]: { lanes: [BRIDGE_LANE], deadline: BRIDGE_DEADLINE },
	[HOURLY]: {
		...POLLERS_SCHEDULE[HOURLY],
		lanes: Arr.filter(POLLERS_SCHEDULE[HOURLY].lanes, (lane) => lane !== BRIDGE_LANE),
	},
})

/** The cron each poller kind rode before #3542 (`POLLERS_SCHEDULE` at 89480bf567). */
const POLLER_CRON = {
	supabase_logs: "* * * * *",
	gcp_security: "*/5 * * * *",
	cloudflare_analytics: "*/5 * * * *",
	gcp_metrics: "*/5 * * * *",
	planetscale: "*/5 * * * *",
	railway_metrics: "*/5 * * * *",
	vercel: "*/5 * * * *",
	aws_security: "*/5 * * * *",
	fleet: "*/5 * * * *",
	fleet_findings: "*/5 * * * *",
	supabase_insights: "*/15 * * * *",
	supabase_discovery: "0 * * * *",
	aws_connections: "0 * * * *",
} as const
const SOURCE_CRON = { CostSource: "*/5 * * * *", SearchConsoleSite: "*/15 * * * *" } as const

/** A target's own time, as `dispatch*ClusterTrigger` reads it: the time it names, else now. */
const due = (at: number | undefined, nowMs: number): boolean => (at ?? nowMs) <= nowMs

/** Poller targets due this minute: the lane they rode fires now, and their own time has come. */
export const duePollers = (
	triggers: ReadonlyArray<PollersClusterTrigger>,
	now: Date,
): ReadonlyArray<PollersClusterTrigger> => {
	const nowMs = now.getTime()
	return Arr.filter(triggers, (t): boolean => {
		switch (t._tag) {
			case "IntegrationPoller":
				return cronMatches(POLLER_CRON[t.target.kind], now) && (t.immediate === true || due(t.dueAt, nowMs))
			case "CostSource":
				return cronMatches(SOURCE_CRON.CostSource, now) && due(t.dueAt, nowMs)
			case "SearchConsoleSite":
				return (
					cronMatches(SOURCE_CRON.SearchConsoleSite, now) && (t.prime === true || due(t.dueAt, nowMs))
				)
			// Nothing else is the bridge's to run. In particular a post-merge review needs no dispatch
			// here: upstream's `cluster_reconcile` lane advances due post-merge rows itself
			// (`PrReviewPostMergeService.runTick`) before it calls the seed, and the list it hands over
			// never holds one.
			default:
				return false
		}
	})
}

/** Alerting work was minute-clocked before #3542 too: due once its own time has come. */
export const dueAlerting = (
	triggers: ReadonlyArray<AlertingClusterTrigger>,
	nowMs: number,
): ReadonlyArray<AlertingClusterTrigger> =>
	Arr.filter(triggers, (t): boolean => {
		switch (t._tag) {
			case "FixVerification":
				return t.verifyAfter <= nowMs
			case "AlertFlowRun":
				return t.immediate === true || due(t.wakeAt, nowMs)
			default:
				return due(t.dueAt, nowMs)
		}
	})

type EffectOf<A> = Effect.Effect<A, unknown>

/**
 * Runs each due target through `run`, four at a time as the Cluster dispatch does. One failure is
 * logged and never stops the rest; an interrupt still interrupts.
 */
export const runEach = <A, E>(items: ReadonlyArray<A>, run: (item: A) => Effect.Effect<unknown, E>): Effect.Effect<void> =>
	Effect.forEach(
		items,
		(item) =>
			run(item).pipe(
				Effect.withSpan("selfhost.cluster_bridge.trigger"),
				Effect.catchCause((cause) =>
					Cause.hasInterruptsOnly(cause)
						? Effect.interrupt
						: Effect.logError("Cluster bridge trigger failed", cause),
				),
			),
		{ concurrency: 4, discard: true },
	)

export type SeedPollers = (input: { readonly triggers: ReadonlyArray<PollersClusterTrigger> }) => Effect.Effect<void>
export type SeedAlerting = (triggers: ReadonlyArray<AlertingClusterTrigger>) => Effect.Effect<void>

type PollersModule = typeof import("../../pollers/src/scheduled")
type AlertingModule = typeof import("../../alerting/src/scheduled")

/** The fork's `seedCluster` for the pollers' `cluster_reconcile` lane. */
export const pollersSeed = (env: PollersWorkerEnv, module: Promise<PollersModule>): SeedPollers =>
	({ triggers }) =>
		Effect.gen(function* () {
			const now = yield* DateTime.nowAsDate
			const dueNow = duePollers(triggers, now)
			const m = yield* Effect.promise(() => module)
			yield* runEach(dueNow, (t): EffectOf<unknown> => {
				switch (t._tag) {
					case "CostSource":
						return m.runCostSourceWake(env, t.orgId, t.sourceId)
					case "SearchConsoleSite":
						return m.runSearchConsoleWake(env, t.orgId, t.siteId, t.prime === true ? "prime" : "tick")
					case "IntegrationPoller":
						return m.runIntegrationWake(env, t.target)
					default:
						return Effect.void
				}
			})
		})

/** The fork's `seedCluster` for the alerting worker's `cluster_reconcile` lane. */
export const alertingSeed = (deps: AlertingClusterEnvDeps, module: Promise<AlertingModule>): SeedAlerting =>
	(triggers) =>
		Effect.gen(function* () {
			const nowMs = yield* Clock.currentTimeMillis
			const dueNow = dueAlerting(triggers, nowMs)
			const m = yield* Effect.promise(() => module)
			yield* runEach(dueNow, (t): EffectOf<unknown> => {
				switch (t._tag) {
					case "FixVerification":
						return m.runFixVerificationWake(deps, t.orgId, t.verificationId)
					case "CustomDomain":
						return m.runCustomDomainWake(deps, {
							orgId: t.orgId,
							pageId: t.pageId,
							hostname: t.hostname,
							revalidate: t.revalidate === true,
						})
					case "AlertFlowRun":
						return m.runAlertFlowWake(deps, t.orgId, t.runId)
					case "AlertDeliveryDestination":
						return m.runAlertDeliveryWake(deps, t.orgId, t.destinationId)
					case "AlertMemberNotifications":
						return m.runAlertMemberDeliveryWake(deps, t.orgId)
					case "IssueEscalation":
						return m.runIssueEscalationWake(deps, t.orgId, t.escalationId)
					case "SmartAlertsNotify":
						return m.runSmartAlertsWake(deps, t.orgId)
				}
			})
		})
