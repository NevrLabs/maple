// NevrLabs selfhost: the cron bridge's due-time rule, its two seeds, and the wiring the scheduler fires —
// the entry point's own workers against fake upstream modules and upstream's own schedule tables.
import { describe, expect, setSystemTime, test } from "bun:test"
import { Array as Arr, DateTime, Effect, Option, Record as Rec } from "effect"
import type {
	AlertingClusterTrigger,
	IntegrationPollerKind,
	PollersClusterTrigger,
} from "@maple/backend-platform/cluster-wake"
import type * as AlertingModule from "../../alerting/src/scheduled"
import type * as PollersModule from "../../pollers/src/scheduled"
import { ALERTING_SCHEDULE, isLaneOf as alertingLaneOf } from "../../alerting/src/schedule"
import { POLLERS_SCHEDULE, isLaneOf as pollersLaneOf } from "../../pollers/src/schedule"
import {
	alertingSchedule,
	alertingSeed,
	BRIDGE_LANE,
	dueAlerting,
	duePollers,
	HOURLY,
	MINUTE,
	pollersSchedule,
	pollersSeed,
	runEach,
} from "./cluster-bridge"
import { makeWorkers } from "./workers"

const at = (minute: number) => DateTime.toDateUtc(DateTime.makeUnsafe(Date.UTC(2026, 11, 20, 3, minute)))
// Ids are branded; the bridge only hands them on, so a fake one is any string typed `never`.
const orgId = "org" as never
const id = "id" as never
const poller = (
	kind: IntegrationPollerKind,
	extra: { readonly dueAt?: number } = {},
): PollersClusterTrigger => ({
	_tag: "IntegrationPoller",
	target: { kind, orgId, connectorId: id, connectionId: id },
	...extra,
})
const NOW = at(5).getTime()

describe("duePollers", () => {
	test("each kind keeps the cron its lane rode before upstream #3542", () => {
		const fiveMinute = poller("cloudflare_analytics")
		const minute = poller("supabase_logs")
		const hourly = poller("aws_connections")
		expect(duePollers([fiveMinute, minute, hourly], at(3))).toEqual([minute])
		expect(duePollers([fiveMinute, minute, hourly], at(5))).toEqual([fiveMinute, minute])
		expect(duePollers([hourly], at(5))).toEqual([])
		expect(duePollers([hourly], at(0))).toEqual([hourly])
	})
	test("cost sources ride */5 and Search Console */15", () => {
		const cost: PollersClusterTrigger = { _tag: "CostSource", orgId, sourceId: id }
		const search: PollersClusterTrigger = { _tag: "SearchConsoleSite", orgId, siteId: id }
		expect(duePollers([cost, search], at(5))).toEqual([cost])
		expect(duePollers([cost, search], at(15))).toEqual([cost, search])
	})
	test("a target whose own time has not come waits", () => {
		const later = poller("supabase_logs", { dueAt: NOW + 1 })
		const now = poller("supabase_logs", { dueAt: NOW })
		expect(duePollers([later, now], at(5))).toEqual([now])
	})
	test("a post-merge review is not the bridge's to run: upstream's reconcile lane advances those rows itself", () => {
		const review: PollersClusterTrigger = {
			_tag: "PostMergeReview",
			orgId,
			reviewId: id,
			commentAttempt: 0,
			dueAt: NOW,
		}
		expect(duePollers([review], at(5))).toEqual([])
	})
})

describe("dueAlerting", () => {
	const flow = (extra: {
		readonly wakeAt?: number
		readonly immediate?: boolean
	}): AlertingClusterTrigger => ({ _tag: "AlertFlowRun", orgId, runId: id, ...extra })
	test("work is due once its own time has come, or now when it names none", () => {
		const escalation = {
			_tag: "IssueEscalation",
			orgId,
			escalationId: id,
		} satisfies AlertingClusterTrigger
		const waiting: AlertingClusterTrigger = { ...escalation, dueAt: NOW + 60_000 }
		const verification: AlertingClusterTrigger = {
			_tag: "FixVerification",
			orgId,
			verificationId: id,
			attempt: 1,
			verifyAfter: NOW + 1,
		}
		expect(dueAlerting([escalation, waiting, verification], NOW)).toEqual([escalation])
		expect(dueAlerting([verification, flow({ wakeAt: NOW + 1 })], NOW)).toEqual([])
		expect(dueAlerting([verification, flow({ wakeAt: NOW + 1, immediate: true })], NOW)).toEqual([
			flow({ wakeAt: NOW + 1, immediate: true }),
		])
	})
})

describe("runEach", () => {
	test("one failing target never stops the others", async () => {
		const ran: number[] = []
		await Effect.runPromise(
			runEach([1, 2, 3], (n) => (n === 2 ? Effect.fail("no token") : Effect.sync(() => ran.push(n)))),
		)
		expect(ran).toEqual([1, 3])
	})
})

describe("the seeds", () => {
	test("the pollers seed runs each due target through upstream's entry point", async () => {
		setSystemTime(at(5))
		const calls: string[] = []
		// SAFETY: the pollers seed calls only these three entry points and `runEach` discards what they
		// return; a call to any other is a TypeError that fails this test.
		const module = {
			runIntegrationWake: (_env: unknown, target: { kind: string }) =>
				Effect.sync(() => calls.push(`poll ${target.kind}`)),
			runCostSourceWake: (_env: unknown, _orgId: unknown, sourceId: string) =>
				Effect.sync(() => calls.push(`cost ${sourceId}`)),
			runSearchConsoleWake: (_env: unknown, _orgId: unknown, siteId: string, mode: string) =>
				Effect.sync(() => calls.push(`search ${siteId} ${mode}`)),
		} as unknown as typeof PollersModule
		const seed = pollersSeed({}, Promise.resolve(module))
		await Effect.runPromise(
			seed({
				triggers: [
					{ _tag: "CostSource", orgId, sourceId: "s" as never },
					poller("supabase_logs"),
					poller("vercel", { dueAt: NOW + 3_600_000 }),
					{ _tag: "SearchConsoleSite", orgId, siteId: "x" as never, prime: true },
				],
			}),
		)
		setSystemTime()
		// Minute 5: a cost source is due, Search Console waits for a */15 minute.
		expect(calls.sort()).toEqual(["cost s", "poll supabase_logs"])
	})
	test("the alerting seed maps every trigger to its entry point", async () => {
		const calls: string[] = []
		const one = (name: string) => () => Effect.sync(() => calls.push(name))
		// SAFETY: the alerting seed calls only these seven entry points and `runEach` discards what they
		// return; a call to any other is a TypeError that fails this test.
		const module = {
			runFixVerificationWake: one("fix"),
			runCustomDomainWake: one("domain"),
			runAlertFlowWake: one("flow"),
			runAlertDeliveryWake: one("delivery"),
			runAlertMemberDeliveryWake: one("member"),
			runIssueEscalationWake: one("escalation"),
			runSmartAlertsWake: one("smart"),
		} as unknown as typeof AlertingModule
		const seed = alertingSeed(
			{
				env: {},
				email: Option.none(),
				statusPages: Option.none(),
				clusterWake: Option.none(),
			},
			Promise.resolve(module),
		)
		await Effect.runPromise(
			seed([
				{ _tag: "FixVerification", orgId, verificationId: id, attempt: 1, verifyAfter: 0 },
				{ _tag: "CustomDomain", orgId, pageId: id, hostname: "status.example.com", revalidate: true },
				{ _tag: "AlertFlowRun", orgId, runId: id },
				{ _tag: "AlertDeliveryDestination", orgId, destinationId: id },
				{ _tag: "AlertMemberNotifications", orgId },
				{ _tag: "IssueEscalation", orgId, escalationId: id, dueAt: NOW + 60_000 },
				{ _tag: "SmartAlertsNotify", orgId },
			]),
		)
		expect(calls.sort()).toEqual(["delivery", "domain", "escalation", "fix", "flow", "member", "smart"])
	})
})

describe("the wiring the scheduler fires", () => {
	// The entry point's own workers (apps/selfhost/src/workers.ts), fed fake upstream modules that record
	// every (cron, lane) they are handed.
	const names = ["alerting", "pollers"] as const
	const laneOf = { alerting: alertingLaneOf, pollers: pollersLaneOf }
	const wired = () => {
		const handed = { alerting: [] as Array<[string, string]>, pollers: [] as Array<[string, string]> }
		// SAFETY: a worker calls only `runScheduled` on its module. The seeds hold the module too, but only
		// the real `runScheduled` runs a seed.
		const fake = (worker: (typeof names)[number]) =>
			({
				runScheduled: (cron: string, lane: string) => {
					handed[worker].push([cron, lane])
					return Effect.void
				},
			}) as unknown as typeof AlertingModule & typeof PollersModule
		const workers = makeWorkers(
			{},
			Option.none(),
			Promise.resolve(fake("alerting")),
			Promise.resolve(fake("pollers")),
		)
		return { handed, workers }
	}
	const fireAll = async (workers: ReturnType<typeof makeWorkers>) => {
		for (const worker of names) {
			for (const [cron, { lanes }] of Rec.toEntries(workers[worker].schedule)) {
				await Promise.all(Arr.map(lanes, (lane) => workers[worker].run(cron, lane)))
			}
		}
	}

	test("every lane of every cron reaches upstream with a cron that lane belongs to", async () => {
		const { handed, workers } = wired()
		await fireAll(workers)
		const refused = Arr.flatMap(names, (worker) =>
			Arr.map(
				Arr.filter(handed[worker], ([cron, lane]) => !laneOf[worker](cron, lane)),
				([cron, lane]) => `${worker} ${cron} ${lane}`,
			),
		)
		expect(refused).toEqual([])
		// and every fired lane hands upstream exactly one call: nothing dropped or doubled on the way
		for (const worker of names) {
			const declared = Arr.reduce(
				Rec.values(workers[worker].schedule),
				0,
				(n, { lanes }) => n + lanes.length,
			)
			expect(handed[worker]).toHaveLength(declared)
		}
	})

	test("the bridge lane rides the minute fire only, handed the hourly cron", async () => {
		const { handed, workers } = wired()
		await fireAll(workers)
		for (const worker of names) {
			expect(workers[worker].schedule[MINUTE].lanes).toContain(BRIDGE_LANE)
			expect(workers[worker].schedule[HOURLY].lanes).not.toContain(BRIDGE_LANE)
			expect(Arr.filter(handed[worker], ([, lane]) => lane === BRIDGE_LANE)).toEqual([[HOURLY, BRIDGE_LANE]])
		}
	})

	test("a fire keeps upstream's budget; the pollers' bridge fire takes the hourly lane's, the longest", () => {
		expect(alertingSchedule()[MINUTE].deadline).toBe(ALERTING_SCHEDULE[MINUTE].deadline)
		for (const [cron, { deadline }] of Rec.toEntries<string, { readonly deadline: string }>(
			POLLERS_SCHEDULE,
		)) {
			if (cron !== MINUTE) expect(pollersSchedule()[cron].deadline).toBe(deadline)
		}
		expect(pollersSchedule()[MINUTE].deadline).toBe("15 minutes")
		expect(pollersSchedule()[MINUTE].lanes).toEqual([BRIDGE_LANE])
	})
})
