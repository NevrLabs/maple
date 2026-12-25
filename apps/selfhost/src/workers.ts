/**
 * NevrLabs selfhost: the two workers `alerting.ts` stands in for — each one's schedule and the effect of
 * one lane of one cron, exactly as upstream's `runScheduled` receives it. Pure (no environment read, no
 * timer, no server), so a test can fire the same `run` the scheduler fires against fake upstream modules.
 * PATCHES #40: the cron bridge rides `cluster_reconcile` on the minute schedule of both workers.
 */
import { Effect, Option } from "effect"
import type * as AlertingModule from "../../alerting/src/scheduled"
import type * as PollersModule from "../../pollers/src/scheduled"
import {
	alertingSchedule,
	alertingSeed,
	pollersSchedule,
	pollersSeed,
	type Schedule,
	upstreamCron,
} from "./cluster-bridge"
import type { selfhostEnv, selfhostStatusBindings } from "./ports"

/** How a lane can fail: what building its layers can fail with, in either worker. */
type LaneError = Effect.Error<
	ReturnType<typeof AlertingModule.runScheduled> | ReturnType<typeof PollersModule.runScheduled>
>

/** What the scheduler fires for one worker: its schedule, and the effect of one lane of one cron. */
export type Worker = Readonly<{
	schedule: Schedule
	run: (cron: string, lane: string) => Promise<Effect.Effect<unknown, LaneError>>
}>

/**
 * Each Cloudflare worker whose crons this process stands in for; no email sender self-hosted.
 * `alertingModule` and `pollersModule` are the upstream modules (dynamic imports at the entry point).
 */
export const makeWorkers = (
	env: ReturnType<typeof selfhostEnv>,
	statusPages: Option.Option<NonNullable<ReturnType<typeof selfhostStatusBindings>>>,
	alertingModule: Promise<typeof AlertingModule>,
	pollersModule: Promise<typeof PollersModule>,
): Readonly<Record<"alerting" | "pollers", Worker>> => ({
	alerting: {
		schedule: alertingSchedule(),
		run: async (cron, lane) =>
			(await alertingModule).runScheduled(
				upstreamCron(cron, lane),
				lane,
				env,
				Option.none(),
				// No chat sessions here. `runScheduled` declares them required, but the layer it hands them to
				// (`chatSessionsLayerIfBound`) takes `undefined` as "not bound".
				undefined as never,
				statusPages,
				undefined,
				undefined,
				alertingSeed(
					{ env, email: Option.none(), statusPages, clusterWake: Option.none() },
					alertingModule,
				),
			),
	},
	pollers: {
		schedule: pollersSchedule(),
		run: async (cron, lane) =>
			(await pollersModule).runScheduled(
				upstreamCron(cron, lane),
				lane,
				env,
				Option.none(),
				undefined,
				pollersSeed(env, pollersModule),
			),
	},
})
