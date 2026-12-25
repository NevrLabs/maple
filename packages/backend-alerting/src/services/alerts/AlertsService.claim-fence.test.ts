// SAFETY-FILE: JSON in this test is emitted by the fixture or unit under test before its fields are asserted.
// BOUNDARY: Test doubles preserve opaque values so the consuming boundary can be exercised.
// The claim fence on a rule's state flush: the claim holds `updated_at` and `last_scheduled_at` at the driver's
// millisecond precision, while a raw-SQL edit (`updated_at = now()`) keeps microseconds. The fence must read
// "same value" as the same millisecond, or such a rule never writes its state again (no error, every tick).
import { afterEach, assert, describe, it } from "@effect/vitest"
import { Array as Arr, Effect, Ref } from "effect"
import { TestClock } from "effect/testing"
import { AlertRuleUpsertRequest } from "@maple/domain/http"
import { makeWarehouseServiceStub } from "@maple/backend-core/warehouse/warehouse-test-support"
import {
	cleanupTestDbs,
	createTestDb,
	executeSql,
	queryFirstRow,
	type TestDb,
} from "@maple/backend-testing/test-pglite"
import {
	adminGrants,
	type AlertServices,
	alertServices,
	asOrgId,
	asUserId,
	createWebhookDestination,
	DEFAULT_CLOCK_EPOCH_MS,
	makeLayer,
	makeWarehouseStub,
	okFetch,
	tracesRow,
} from "./alerts-service-test-support"

const trackedDbs: TestDb[] = []

afterEach(() => cleanupTestDbs(trackedDbs))

const stub = makeWarehouseStub({
	tracesAggregateRows: Arr.map(["svc-a", "svc-b"], (groupName) =>
		tracesRow({ groupName, count: 200, errorRate: 0.5, estimatedSpanCount: 200 }),
	),
})

const createRule = (
	alerts: AlertServices,
	orgId: ReturnType<typeof asOrgId>,
	userId: ReturnType<typeof asUserId>,
) =>
	createWebhookDestination(alerts, orgId, userId).pipe(
		Effect.flatMap((destination) =>
			alerts.createRule(
				orgId,
				userId,
				adminGrants,
				new AlertRuleUpsertRequest({
					name: "Error rate per service",
					severity: "critical",
					enabled: true,
					signalType: "error_rate",
					comparator: "gt",
					threshold: 5,
					windowMinutes: 5,
					minimumSampleCount: 10,
					groupBy: ["service.name"],
					destinationIds: [destination.id],
				}),
			),
		),
	)

/** The newest `last_evaluated_at` among the rule's state rows: it moves only when a flush went in. */
const lastEvaluatedAt = (testDb: TestDb, ruleId: string) =>
	Effect.promise(() =>
		queryFirstRow<{ at: Date | null }>(
			testDb,
			"select max(last_evaluated_at) as at from alert_rule_states where rule_id = $1",
			[ruleId],
		),
	).pipe(Effect.map((row) => row?.at ?? null))

describe("AlertsService state fence at the driver's timestamp precision", () => {
	it.effect("a rule whose updated_at carries microseconds still writes its state under claim", () => {
		const testDb = createTestDb(trackedDbs)
		return Effect.gen(function* () {
			yield* TestClock.setTime(DEFAULT_CLOCK_EPOCH_MS)
			const alerts = yield* alertServices
			const rule = yield* createRule(alerts, asOrgId("org_fence_micro"), asUserId("user_fence_micro"))

			// A raw-SQL edit path stamps updated_at with now(): the same value at the precision the
			// driver holds, a different timestamp in Postgres.
			yield* Effect.promise(() =>
				executeSql(
					testDb,
					"update alert_rules set updated_at = updated_at + interval '917 microseconds' where id = $1",
					[rule.id],
				),
			)
			yield* alerts.runSchedulerTick()

			assert.strictEqual((yield* lastEvaluatedAt(testDb, rule.id))?.getTime(), DEFAULT_CLOCK_EPOCH_MS)
		}).pipe(Effect.provide(makeLayer(testDb, stub, { fetch: okFetch })))
	})

	it.effect(
		"a claim whose last_scheduled_at carries microseconds still fences for the tick that holds it",
		() => {
			const testDb = createTestDb(trackedDbs)
			// The rule to touch on the next warehouse read: set once the first tick is done, cleared by the touch.
			const pendingTouch = Ref.makeUnsafe<string | null>(null)
			const touchClaim = Ref.getAndSet(pendingTouch, null).pipe(
				Effect.flatMap((ruleId) =>
					ruleId === null
						? Effect.void
						: Effect.promise(() =>
								queryFirstRow(
									testDb,
									"update alert_rule_claims set last_scheduled_at = last_scheduled_at + interval '500 microseconds' where rule_id = $1 returning rule_id",
									[ruleId],
								),
							),
				),
			)
			// An operator's raw-SQL reset script touches the claim row after the tick claimed the rule and
			// before its state rows are flushed: the same claim at the driver's precision.
			const touched = makeWarehouseServiceStub({
				...stub,
				compiledQuery: (tenant, compiled, options) =>
					touchClaim.pipe(Effect.andThen(stub.compiledQuery(tenant, compiled, options))),
				compiledQueryWithCapabilities: (tenant, compile) =>
					touchClaim.pipe(Effect.andThen(stub.compiledQueryWithCapabilities(tenant, compile))),
			})
			return Effect.gen(function* () {
				yield* TestClock.setTime(DEFAULT_CLOCK_EPOCH_MS)
				const alerts = yield* alertServices
				const rule = yield* createRule(
					alerts,
					asOrgId("org_fence_claim"),
					asUserId("user_fence_claim"),
				)
				yield* alerts.runSchedulerTick()
				const first = yield* lastEvaluatedAt(testDb, rule.id)
				assert.isNotNull(first)

				yield* Ref.set(pendingTouch, rule.id)
				yield* TestClock.adjust(60_000)
				yield* alerts.runSchedulerTick()

				// The second tick's flush went in under the touched claim.
				assert.isTrue((yield* lastEvaluatedAt(testDb, rule.id))! > first)
			}).pipe(Effect.provide(makeLayer(testDb, touched, { fetch: okFetch })))
		},
	)
})
