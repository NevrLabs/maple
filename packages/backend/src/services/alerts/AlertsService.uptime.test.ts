// SAFETY-FILE: JSON in this test is emitted by the fixture or unit under test before its fields are asserted.
// BOUNDARY: Test doubles preserve opaque values so the consuming boundary can be exercised.
import { AlertValidationError } from "@maple/domain/http"
import { afterEach, assert, describe, it } from "@effect/vitest"
import { Clock, Effect, Array as Arr } from "effect"
import * as SecureRandom from "effect/crypto/SecureRandom"
import { TestClock } from "effect/testing"
import { type AlertDestinationId, AlertRuleUpsertRequest, OrgId } from "@maple/domain/http"
import { cleanupTestDbs, createTestDb, queryFirstRow, type TestDb } from "@maple/backend/testing/test-pglite"
import { Database } from "@maple/backend/platform/DatabaseLive"
import * as PG from "@maple-dev/effect-orm/postgres"
import { AlertRules, UptimeMonitorStates, UptimeMonitors } from "@maple/db/tables"
import {
	AlertRuleId as AlertRuleIdSchema,
	UptimeMonitorId as UptimeMonitorIdSchema,
	type UptimeMonitorStatus,
} from "@maple/primitives"
import { type UptimeCertificate, type UptimeMonitorConfig } from "@maple/domain/uptime"
import { uptimeRuleFields } from "./AlertRuleModel"
import {
	makeWarehouseStub,
	DEFAULT_CLOCK_EPOCH_MS,
	makeLayer,
	asOrgId,
	asUserId,
	adminGrants,
	alertServices,
} from "./alerts-service-test-support"
import { executeSql } from "@maple/backend/testing/test-pglite";

const trackedDbs: TestDb[] = []

afterEach(() => cleanupTestDbs(trackedDbs))

type AlertRuleIdType = AlertRuleIdSchema
type UptimeMonitorIdType = UptimeMonitorIdSchema
type OrgIdType = OrgId

interface SeededMonitor {
	readonly ruleId: AlertRuleIdType
	readonly monitorId: UptimeMonitorIdType
}

/** A monitor with its backing rule and state, as `UptimeMonitorsService.create` writes them. */
const seedUptimeMonitor = (
	testDb: TestDb,
	input: {
		readonly orgId: OrgIdType
		readonly name: string
		readonly serviceName: string | null
		readonly destinationIds: ReadonlyArray<AlertDestinationId>
		readonly config: UptimeMonitorConfig
		readonly status: UptimeMonitorStatus
		readonly error?: string
		readonly certificate?: UptimeCertificate
		readonly lastPingAt?: number
		readonly enabled?: boolean
		readonly tier?: "core" | "info"
	},
): Effect.Effect<SeededMonitor> =>
	Effect.gen(function* () {
		const database = yield* Database
		const now = yield* Clock.currentTimeMillis
		const ruleId = AlertRuleIdSchema.make(SecureRandom.uuidV4Unsafe())
		const monitorId = UptimeMonitorIdSchema.make(SecureRandom.uuidV4Unsafe())
		const enabled = input.enabled ?? true
		yield* database.execute((db) =>
			db.transaction(
				Effect.gen(function* () {
					yield* db.run(
						PG.insertInto(AlertRules).values({
							id: ruleId,
							orgId: input.orgId,
							...uptimeRuleFields({ ...input, enabled }),
							lastScheduledAt: null,
							createdAt: now,
							updatedAt: now,
							createdBy: "user_uptime",
							updatedBy: "user_uptime",
						}),
					)
					yield* db.run(
						PG.insertInto(UptimeMonitors).values({
							id: monitorId,
							orgId: input.orgId,
							name: input.name,
							kind: input.config._tag,
							configJson: input.config,
							intervalSeconds: 60,
							failuresToDown: 1,
							serviceName: input.serviceName,
							alertRuleId: ruleId,
							heartbeatToken:
								input.config._tag === "heartbeat" ? SecureRandom.uuidV4Unsafe() : null,
							enabled,
							tier: input.tier ?? "core",
							createdBy: asUserId("user_uptime"),
							createdAt: now,
							updatedAt: now,
						}),
					)
					yield* db.run(
						PG.insertInto(UptimeMonitorStates).values({
							monitorId,
							orgId: input.orgId,
							status: input.status,
							consecutiveFailures: 0,
							consecutiveSuccesses: 0,
							statusChangedAt: null,
							lastCheckJson:
								input.error === undefined && input.certificate === undefined
									? null
									: {
											at: now,
											ok: input.error === undefined,
											durationMs: 80,
											statusCode: input.error === undefined ? 200 : 503,
											error: input.error ?? null,
											traceId: null,
											...(input.certificate === undefined
												? undefined
												: { certificate: input.certificate }),
										},
							recentJson: [],
							lastPingAt: input.lastPingAt ?? null,
							updatedAt: now,
						}),
					)
				}),
			),
		)
		return { ruleId, monitorId }
	}).pipe(Effect.provide(testDb.layer), Effect.orDie)

const httpMonitorConfig: UptimeMonitorConfig = {
	_tag: "http",
	url: "https://checkout.example.com/health",
	method: "GET",
	headers: {},
	assertions: [{ _tag: "status", op: "is", value: "2xx" }],
	timeoutMs: 5000,
}

describe("AlertsService uptime rules", () => {
	it.effect("a heartbeat goes down only once its interval and grace have passed", () => {
		const testDb = createTestDb(trackedDbs)
		return Effect.gen(function* () {
			yield* TestClock.setTime(DEFAULT_CLOCK_EPOCH_MS)
			const alerts = yield* alertServices
			const orgId = asOrgId("org_uptime_heartbeat")
			const { monitorId } = yield* seedUptimeMonitor(testDb, {
				orgId,
				name: "Nightly backup",
				serviceName: "backup-job",
				destinationIds: [],
				config: {
					_tag: "heartbeat",
					schedule: { _tag: "interval", seconds: 300 },
					graceSeconds: 60,
				},
				status: "up",
				lastPingAt: DEFAULT_CLOCK_EPOCH_MS,
			})
			const tickAt = (minutes: number) =>
				Effect.gen(function* () {
					yield* TestClock.setTime(DEFAULT_CLOCK_EPOCH_MS + minutes * 60_000)
					yield* alerts.runSchedulerTick()
					return (yield* alerts.listIncidents(orgId)).incidents
				})

			assert.lengthOf(yield* tickAt(5), 0)
			// 6 minutes is the interval plus the grace exactly: not yet overdue.
			assert.lengthOf(yield* tickAt(6), 0)
			const overdue = yield* tickAt(7)
			assert.deepStrictEqual(
				Arr.map(overdue, (incident) => [incident.groupKey, incident.status]),
				[["backup-job", "open"]],
			)
			const state = yield* Effect.promise(() =>
				queryFirstRow<{ status: string; last_check_json: { readonly error: string } }>(
					testDb,
					"select status, last_check_json from uptime_monitor_states where monitor_id = $1",
					[monitorId],
				),
			)
			assert.strictEqual(state?.status, "down")
			assert.strictEqual(state?.last_check_json.error, "No ping since 2023-11-14 22:13 UTC (7 min ago)")
		}).pipe(Effect.provide(makeLayer(testDb, makeWarehouseStub({}))))
	})

	it.effect(
		"the generic rule APIs refuse to create, edit or delete uptime rules and do not list them",
		() => {
			const testDb = createTestDb(trackedDbs)
			return Effect.gen(function* () {
				yield* TestClock.setTime(DEFAULT_CLOCK_EPOCH_MS)
				const alerts = yield* alertServices
				const orgId = asOrgId("org_uptime_generic")
				const userId = asUserId("user_uptime_generic")
				const request = new AlertRuleUpsertRequest({
					name: "Sneaky uptime",
					severity: "critical",
					signalType: "uptime",
					comparator: "gte",
					threshold: 1,
					windowMinutes: 1,
				})
				const created = yield* Effect.flip(alerts.createRule(orgId, userId, adminGrants, request))
				assert.instanceOf(created, AlertValidationError)

				const { ruleId } = yield* seedUptimeMonitor(testDb, {
					orgId,
					name: "Monitor rule",
					serviceName: null,
					destinationIds: [],
					config: httpMonitorConfig,
					status: "up",
				})
				assert.lengthOf((yield* alerts.listRules(orgId)).rules, 0)
				const edited = yield* Effect.flip(
					alerts.updateRule(orgId, userId, adminGrants, ruleId, request),
				)
				assert.strictEqual(edited._tag, "@maple/http/errors/AlertValidationError")
				const deleted = yield* Effect.flip(alerts.deleteRule(orgId, adminGrants, ruleId))
				assert.strictEqual(deleted._tag, "@maple/http/errors/AlertRuleNotFoundError")
			}).pipe(Effect.provide(makeLayer(testDb, makeWarehouseStub({}))))
		},
	)
	it.effect("auto incidents are minor for informational components and major for core ones", () => {
		const testDb = createTestDb(trackedDbs)
		return Effect.gen(function* () {
			yield* TestClock.setTime(DEFAULT_CLOCK_EPOCH_MS)
			const alerts = yield* alertServices
			const orgId = asOrgId("org_uptime_tiers")
			const core = yield* seedUptimeMonitor(testDb, {
				orgId,
				name: "Postgres",
				serviceName: "postgresql",
				destinationIds: [],
				config: httpMonitorConfig,
				status: "down",
			})
			const info = yield* seedUptimeMonitor(testDb, {
				orgId,
				name: "Printer",
				serviceName: "printer",
				destinationIds: [],
				config: httpMonitorConfig,
				status: "down",
			})
			const pageId = crypto.randomUUID()
			yield* Effect.promise(() =>
				executeSql(
					testDb,
					`INSERT INTO status_pages (id, org_id, name, slug, auto_incidents, created_by, created_at, updated_at)
					 VALUES ($1, $2, $3, $4, $5, $6, now(), now())`,
					[pageId, orgId, "Homelab", "tiers-page", "publish", "user_uptime"],
				),
			)
			for (const [name, group, monitorId] of [
				["Postgres", "Databases", core.monitorId],
				["Printer", "Informational · Home", info.monitorId],
			] as const) {
				yield* Effect.promise(() =>
					executeSql(
						testDb,
						`INSERT INTO status_page_components (id, org_id, page_id, name, group_name, monitor_id, created_at, updated_at)
						 VALUES ($1, $2, $3, $4, $5, $6, now(), now())`,
						[crypto.randomUUID(), orgId, pageId, name, group, monitorId],
					),
				)
			}
			yield* alerts.runSchedulerTick()
			const rows = yield* Effect.promise(() =>
				testDb.pglite.query<{ title: string; impact: string }>(
					"SELECT title, impact FROM status_page_incidents ORDER BY title",
				),
			)
			assert.deepStrictEqual(rows.rows, [
				{ title: "Postgres is down", impact: "major" },
				{ title: "Printer is down", impact: "minor" },
			])
		}).pipe(Effect.provide(makeLayer(testDb, makeWarehouseStub({}))))
	})

	it.effect("an info monitor that is down opens no incident, and demoting a core one resolves it", () => {
		const testDb = createTestDb(trackedDbs)
		return Effect.gen(function* () {
			yield* TestClock.setTime(DEFAULT_CLOCK_EPOCH_MS)
			const alerts = yield* alertServices
			const orgId = asOrgId("org_uptime_tier_rules")
			const seed = (name: string, tier: "core" | "info") =>
				seedUptimeMonitor(testDb, {
					orgId,
					name,
					serviceName: name.toLowerCase(),
					destinationIds: [],
					config: httpMonitorConfig,
					status: "down",
					error: "Connection refused",
					tier,
				})
			const core = yield* seed("Postgres", "core")
			yield* seed("Printer", "info")

			yield* alerts.runSchedulerTick()
			const open = (yield* alerts.listIncidents(orgId)).incidents.filter((i) => i.status === "open")
			assert.deepStrictEqual(
				open.map((incident) => [incident.ruleName, incident.severity]),
				[["Postgres", "critical"]],
			)

			// What UptimeMonitorsService.update writes when the monitor becomes info.
			yield* Effect.promise(() =>
				executeSql(testDb, "update alert_rules set enabled = false where id = $1", [core.ruleId]),
			)
			yield* TestClock.adjust(Duration.minutes(1))
			yield* alerts.runSchedulerTick()
			const after = (yield* alerts.listIncidents(orgId)).incidents
			assert.deepStrictEqual(
				after.map((incident) => [incident.ruleName, incident.status]),
				[["Postgres", "resolved"]],
			)
		}).pipe(Effect.provide(makeLayer(testDb, makeWarehouseStub({}))))
	})
})

// Fork-only cases follow; the cases above are upstream's (apps/selfhost/PATCHES.md).
// SAFETY-FILE: JSON in this test is emitted by the fixture or unit under test before its fields are asserted.
// BOUNDARY: Test doubles preserve opaque values so the consuming boundary can be exercised.
/** Fetch bodies arrive as a string or, from the Effect HTTP client, as bytes. */
	body instanceof Uint8Array ? new TextDecoder().decode(body) : typeof body === "string" ? body : ""
afterEach(() => cleanupTestDbs(trackedDbs))
/** A monitor with its backing rule and state, as `UptimeMonitorsService.create` writes them. */
	Effect.gen(function* () {
		const database = yield* Database
		const now = yield* Clock.currentTimeMillis
		const ruleId = AlertRuleIdSchema.make(SecureRandom.uuidV4Unsafe())
		const monitorId = UptimeMonitorIdSchema.make(SecureRandom.uuidV4Unsafe())
		const enabled = input.enabled ?? true
		yield* database.execute((db) =>
			db.transaction(
				Effect.gen(function* () {
					yield* db.run(
						PG.insertInto(AlertRules).values({
							id: ruleId,
							orgId: input.orgId,
							...uptimeRuleFields({ ...input, enabled }),
							lastScheduledAt: null,
							createdAt: now,
							updatedAt: now,
							createdBy: "user_uptime",
							updatedBy: "user_uptime",
						}),
					)
					yield* db.run(
						PG.insertInto(UptimeMonitors).values({
							id: monitorId,
							orgId: input.orgId,
							name: input.name,
							kind: input.config._tag,
							configJson: input.config,
							intervalSeconds: 60,
							failuresToDown: 1,
							serviceName: input.serviceName,
							alertRuleId: ruleId,
							heartbeatToken:
								input.config._tag === "heartbeat" ? SecureRandom.uuidV4Unsafe() : null,
							enabled,
							tier: input.tier ?? "core",
							createdBy: asUserId("user_uptime"),
							createdAt: now,
							updatedAt: now,
						}),
					)
					yield* db.run(
						PG.insertInto(UptimeMonitorStates).values({
							monitorId,
							orgId: input.orgId,
							status: input.status,
							consecutiveFailures: 0,
							consecutiveSuccesses: 0,
							statusChangedAt: null,
							lastCheckJson:
								input.error === undefined && input.certificate === undefined
									? null
									: {
											at: now,
											ok: input.error === undefined,
											durationMs: 80,
											statusCode: input.error === undefined ? 200 : 503,
											error: input.error ?? null,
											traceId: null,
											...(input.certificate === undefined
												? undefined
												: { certificate: input.certificate }),
										},
							recentJson: [],
							lastPingAt: input.lastPingAt ?? null,
							updatedAt: now,
						}),
					)
				}),
			),
		)
		return { ruleId, monitorId }
	}).pipe(Effect.provide(testDb.layer), Effect.orDie)
	Effect.promise(() =>
		executeSql(
			testDb,
			"update uptime_monitor_states set last_check_json = jsonb_set(last_check_json, '{certificate}', $2::jsonb) where monitor_id = $1",
			[monitorId, JSON.stringify(certificate)],
		),
	)
	Effect.promise(() =>
		executeSql(testDb, "update uptime_monitor_states set status = $2 where monitor_id = $1", [
			monitorId,
			status,
		]),
	)
