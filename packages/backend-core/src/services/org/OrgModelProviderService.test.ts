import { afterEach, assert, describe, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer, Option, Result, Schema } from "effect"
import { ModelProviderUpdateRequest } from "@maple/domain/http"
import { OrgId, UserId } from "@maple/primitives"
import { Env } from "@maple/backend-platform/Env"
import { cleanupTestDbs, createTestDb, type TestDb } from "@maple/backend-testing/test-pglite"
import { MAPLE_TEST_OIDC_KEY } from "@maple/backend-testing/oidc-test-key"
import { OrgModelProviderService } from "./OrgModelProviderService"

const trackedDbs: TestDb[] = []
afterEach(() => cleanupTestDbs(trackedDbs))

const config = {
	PORT: "3472",
	TINYBIRD_HOST: "https://api.tinybird.co",
	TINYBIRD_TOKEN: "test-token",
	MAPLE_AUTH_MODE: "self_hosted",
	MAPLE_ROOT_PASSWORD: "test-root-password",
	MAPLE_DEFAULT_ORG_ID: "default",
	MAPLE_INGEST_KEY_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
	MAPLE_INGEST_KEY_LOOKUP_HMAC_KEY: "maple-test-lookup-secret",
	MAPLE_INGEST_PUBLIC_URL: "https://ingest.test/",
	MAPLE_API_BASE_URL: "https://api.maple.test/",
	MAPLE_AWS_OIDC_SIGNING_KEY: MAPLE_TEST_OIDC_KEY.privateKey,
}

const makeLayer = (testDb: TestDb) =>
	Layer.effect(OrgModelProviderService, OrgModelProviderService.make).pipe(
		Layer.provide(testDb.layer),
		Layer.provide(Env.layer),
		Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(config))),
	)

const orgId = Schema.decodeSync(OrgId)("org_models")
const userId = Schema.decodeSync(UserId)("user_1")
const request = (input: ConstructorParameters<typeof ModelProviderUpdateRequest>[0] & object) =>
	new ModelProviderUpdateRequest(input)

describe("OrgModelProviderService.set", () => {
	it.effect(
		"a federated row carries the provider's IDs, or an endpoint of the org's own, never neither nor both",
		() => {
			const testDb = createTestDb(trackedDbs)
			return Effect.gen(function* () {
				const service = yield* OrgModelProviderService
				// Nothing to exchange the token with and nowhere to send it: the row could never run a
				// pass (2026-12-14: `no_diagnosis` on every investigation).
				const neither = yield* Effect.flip(
					service.set(
						orgId,
						userId,
						request({ provider: "anthropic", credential: "workload_identity" }),
					),
				)
				assert.strictEqual(neither._tag, "@maple/http/model-provider/ModelProviderValidationError")
				assert.include(neither.message, "federation's IDs")
				assert.strictEqual((yield* service.get(orgId)).provider, "maple")

				// The provider's federation: its rule and accounts, and the provider's own endpoint.
				const federated = yield* service.set(
					orgId,
					userId,
					request({
						provider: "anthropic",
						credential: "workload_identity",
						federation: {
							federationRuleId: "fdrl_1",
							organizationId: "org-uuid",
							serviceAccountId: "svac_1",
						},
					}),
				)
				assert.strictEqual(federated.provider, "anthropic")
				assert.isNull(federated.baseUrl)
				assert.isNull(federated.keyHint)
				assert.deepStrictEqual(federated.federation, {
					federationRuleId: "fdrl_1",
					organizationId: "org-uuid",
					serviceAccountId: "svac_1",
				})
				const resolved = yield* service.resolveForRun(orgId)
				assert.isTrue(Option.isSome(resolved) && Option.isSome(resolved.value.federation))

				// Both is a contradiction the provider would not resolve.
				const both = yield* Effect.flip(
					service.set(
						orgId,
						userId,
						request({
							provider: "anthropic",
							credential: "workload_identity",
							baseUrl: "https://models.example.test/anthropic",
							federation: { federationRuleId: "f", organizationId: "o", serviceAccountId: "s" },
						}),
					),
				)
				assert.include(both.message, "Choose one for Anthropic")
				// The other provider's IDs do not fit this card.
				const otherProvider = yield* Effect.flip(
					service.set(
						orgId,
						userId,
						request({
							provider: "anthropic",
							credential: "workload_identity",
							federation: { identityProviderId: "wip_1", serviceAccountId: "sa_1" },
						}),
					),
				)
				assert.include(otherProvider.message, "needs its own federation")

				// A gateway speaking the Anthropic protocol that verifies this deployment's JWKS itself is
				// the other combination workload identity exists for.
				const gateway = yield* service.set(
					orgId,
					userId,
					request({
						provider: "anthropic",
						credential: "workload_identity",
						baseUrl: "https://models.example.test/anthropic",
					}),
				)
				assert.strictEqual(gateway.credential, "workload_identity")
				assert.isNull(gateway.federation)
				assert.isNull(gateway.keyHint)
			}).pipe(Effect.provide(makeLayer(testDb)))
		},
	)

	it("a blank federation ID does not decode, so no row can carry one to the provider", () => {
		// Both IDs a provider reads, the workspace when it is sent blank, and blanks that are not empty.
		const blankId = Effect.runSync(
			Effect.result(
				Schema.decodeEffect(ModelProviderUpdateRequest)({
					provider: "openai",
					credential: "workload_identity",
					federation: { identityProviderId: "", serviceAccountId: "sa_1" },
				}),
			),
		)
		const blankWorkspace = Effect.runSync(
			Effect.result(
				Schema.decodeEffect(ModelProviderUpdateRequest)({
					provider: "anthropic",
					credential: "workload_identity",
					federation: {
						federationRuleId: "fdrl_1",
						organizationId: "o",
						serviceAccountId: "svac_1",
						workspaceId: "",
					},
				}),
			),
		)
		const whole = Effect.runSync(
			Effect.result(
				Schema.decodeEffect(ModelProviderUpdateRequest)({
					provider: "openai",
					credential: "workload_identity",
					federation: { identityProviderId: "wip_1", serviceAccountId: "sa_1" },
				}),
			),
		)
		assert.isTrue(Result.isFailure(blankId))
		assert.isTrue(Result.isFailure(blankWorkspace))
		assert.isTrue(
			Result.isFailure(
				Effect.runSync(
					Effect.result(
						Schema.decodeEffect(ModelProviderUpdateRequest)({
							provider: "openai",
							credential: "workload_identity",
							federation: { identityProviderId: "  ", serviceAccountId: "sa_1" },
						}),
					),
				),
			),
		)
		assert.isTrue(Result.isSuccess(whole))
	})

	it.effect("still takes an API key for a provider's own API", () => {
		const testDb = createTestDb(trackedDbs)
		return Effect.gen(function* () {
			const service = yield* OrgModelProviderService
			const saved = yield* service.set(
				orgId,
				userId,
				request({ provider: "anthropic", apiKey: "sk-ant-0123456789abcd" }),
			)
			assert.strictEqual(saved.credential, "api_key")
			assert.strictEqual(saved.keyHint, "abcd")
			const resolved = yield* service.resolveForRun(orgId)
			assert.isTrue(Option.isSome(resolved))
		}).pipe(Effect.provide(makeLayer(testDb)))
	})
})
