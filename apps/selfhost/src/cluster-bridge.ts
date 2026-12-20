// NevrLabs selfhost: cron bridge for the work upstream #3542 moved off cron onto Effect Cluster.
import { Cause, Clock, Effect } from "effect"
import type { AlertingClusterTrigger, PollersClusterTrigger } from "@maple/backend/platform/cluster-wake"
import type { AlertingClusterEnvDeps } from "../../alerting/src/scheduled"
import type { AlertingWorkerEnv } from "../../alerting/src/worker"
import type { PollersWorkerEnv } from "../../pollers/src/worker"
import { cronMatches } from "./cron"

/**
 * Upstream #3542 moved every per-target job (cost sync, the 13 integration pollers, Search Console,
 * alert flows, escalations, fix verification, alert deliveries, status-page custom domains, Smart
 * Alerts) off cron and onto Effect Cluster entities that exist only on Cloudflare. The selfhost has
 * no Cluster, so its scheduler fires upstream's `cluster_reconcile` lane every minute instead of
 * hourly: that lane lists every live target with its due time and hands the list to `seedCluster`,
 * and the seed here runs each due target through the same exported entry point its entity would
 * have called. No upstream file is modified; delete this file and its two call sites in
 * `alerting.ts` when upstream ships a non-Cloudflare runner. PATCHES #40.
 */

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
	return triggers.filter((t): boolean => {
		switch (t._tag) {
			case "IntegrationPoller":
				return cronMatches(POLLER_CRON[t.target.kind], now) && (t.immediate === true || due(t.dueAt, nowMs))
			case "CostSource":
				return cronMatches(SOURCE_CRON.CostSource, now) && due(t.dueAt, nowMs)
			case "SearchConsoleSite":
				return (
					cronMatches(SOURCE_CRON.SearchConsoleSite, now) && (t.prime === true || due(t.dueAt, nowMs))
				)
			// A post-merge review runs in apps/ai, which the selfhost does not host.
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
	triggers.filter((t): boolean => {
		switch (t._tag) {
			case "FixVerification":
				return t.verifyAfter <= nowMs
			case "AlertFlowRun":
				return t.immediate === true || due(t.wakeAt, nowMs)
			default:
				return due(t.dueAt, nowMs)
		}
	})

type EffectOf<A> = Effect.Effect<A, unknown, never>

/**
 * Runs each due target through `run`, four at a time as the Cluster dispatch does. One failure is
 * logged and never stops the rest; an interrupt still interrupts.
 */
export const runEach = <A>(items: ReadonlyArray<A>, run: (item: A) => EffectOf<unknown>) =>
	Effect.forEach(
		items,
		(item) =>
			run(item).pipe(
				Effect.withSpan("selfhost.cluster_bridge.trigger"),
				Effect.catchCause((cause) =>
					Cause.hasInterruptsOnly(cause)
						? Effect.interrupt()
						: Effect.logError("Cluster bridge trigger failed", cause),
				),
			),
		{ concurrency: 4, discard: true },
	) as Effect.Effect<void>

export type SeedPollers = (input: { readonly triggers: ReadonlyArray<PollersClusterTrigger> }) => Effect.Effect<void>
export type SeedAlerting = (triggers: ReadonlyArray<AlertingClusterTrigger>) => Effect.Effect<void>

type PollersModule = typeof import("../../pollers/src/scheduled")
type AlertingModule = typeof import("../../alerting/src/scheduled")

/** The fork's `seedCluster` for the pollers' `cluster_reconcile` lane. */
export const pollersSeed = (env: PollersWorkerEnv, module: Promise<PollersModule>): SeedPollers =>
	({ triggers }) =>
		Effect.gen(function* () {
			const dueNow = duePollers(triggers, new Date(yield* Clock.currentTimeMillis))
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
			const dueNow = dueAlerting(triggers, yield* Clock.currentTimeMillis)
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
