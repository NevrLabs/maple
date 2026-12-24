/**
 * The ClickHouse schema-apply Workflow body (`runClickHouseSchemaApply`, unmodified), run
 * in-process. `Cloudflare.WorkflowStep` is provided by a step runner that executes each
 * `durableStep` inline with its configured retries; there is no replay journal, which is fine:
 * every migration statement is `IF NOT EXISTS` and progress is tracked in
 * `_maple_schema_migrations`, so a crashed run is simply re-applied.
 */
import { EdgeCacheServiceLive } from "@maple/backend-platform/CacheBackendLive"
import { DatabasePgLive } from "@maple/backend-platform/DatabasePgLive"
import { withPgConnectionScope } from "@maple/backend-platform/pg-connection-scope"
import { layerMapleDbConnection } from "@maple/backend-platform/pg-connection-source"
import { workerEnvLayer } from "@maple/infra/worker-runtime"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { Clock, Duration, Effect, Layer, Number as Num, Schedule } from "effect"
import { FetchHttpClient } from "effect/http"
import { runClickHouseSchemaApply } from "../../api/src/workflows/ClickHouseSchemaApplyWorkflow.run"

const toDuration = (delay: string | number | undefined): Duration.Duration =>
	typeof delay === "number" ? Duration.millis(delay) : delay ? Duration.fromInputUnsafe(delay as Duration.Input) : Duration.seconds(1)

/** A step's Effect as alchemy's `task` hands it to `do`. */
const stepEffect = <T, E, R, RR>(options: Cloudflare.WorkflowTaskOptions<T, R, RR, E>) =>
	// SAFETY: `task` provides the workflow body's services first. It leaves out the Scope, which `do` supplies per attempt, and
	// WorkflowStepContext, which no schema-apply step reads.
	// oxlint-disable-next-line effecttsgo/unsafe-effect-type-assertion -- the step API types the remaining requirements as any; alchemy narrows them the same way.
	options.effect as Effect.Effect<T, E>

const InlineWorkflowStep = Layer.succeed(Cloudflare.WorkflowStep, {
	do: (options) => {
		const retries = options.retries?.limit ?? 0
		const base = toDuration(options.retries?.delay)
		const schedule =
			options.retries?.backoff === "exponential"
				? Schedule.exponential(base)
				: // ponytail: "linear" retries at a constant delay (effect 4 has no linear schedule); fine for a few retries.
					Schedule.spaced(base)
		return Effect.scoped(stepEffect(options)).pipe(
			Effect.retry(Schedule.max([schedule, Schedule.recurs(retries)])),
			Effect.withSpan(`schema-apply.step ${options.name}`),
		)
	},
	sleep: (_name, duration) => Effect.sleep(toDuration(duration)),
	sleepUntil: (_name, ts) =>
		Effect.flatMap(Clock.currentTimeMillis, (now) =>
			Effect.sleep(Duration.millis(Num.max(0, Num.subtract(typeof ts === "number" ? ts : ts.getTime(), now)))),
		),
	// oxlint-disable-next-line maple/no-effect-die -- the step API gives waitForEvent no error channel, and the schema apply never waits for an event.
	waitForEvent: () => Effect.die(new Error("selfhost: waitForEvent unsupported")),
})

export const runSchemaApplyInline = (orgId: string, runId: string, env: Record<string, unknown>) =>
	Effect.runPromise(
		withPgConnectionScope(runClickHouseSchemaApply({ orgId, runId })).pipe(
			// oxlint-disable-next-line effecttsgo/strict-effect-provide -- this function is the entry point: the workflow body has no other caller.
			Effect.provide(
				Layer.mergeAll(DatabasePgLive, EdgeCacheServiceLive, workerEnvLayer(env), FetchHttpClient.layer, InlineWorkflowStep).pipe(
					Layer.provideMerge(layerMapleDbConnection(env)),
				),
			),
			Effect.tap((r) => Effect.logInfo("selfhost: schema apply finished", r)),
		),
	).then(() => undefined)
