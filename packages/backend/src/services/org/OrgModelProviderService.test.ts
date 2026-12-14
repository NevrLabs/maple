import { afterEach, assert, describe, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer, Option, Schema } from "effect"
import { ModelProviderUpdateRequest } from "@maple/domain/http"
import { OrgId, UserId } from "@maple/primitives"
import { Env } from "@maple/backend/platform/Env"
import { cleanupTestDbs, createTestDb, type TestDb } from "@maple/backend/testing/test-pglite"
import { MAPLE_TEST_OIDC_KEY } from "../integrations/aws/fake-aws"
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
	it.effect("refuses workload identity without an endpoint of the org's own", () => {
		const testDb = createTestDb(trackedDbs)
		return Effect.gen(function* () {
			const service = yield* OrgModelProviderService
			// Anthropic's own API authenticates with an API key: a token minted here is not one,
			// so the row could never run a pass (2026-12-14: `no_diagnosis` on every investigation).
			const direct = yield* Effect.flip(
				service.set(
					orgId,
					userId,
					request({ provider: "anthropic", credential: "workload_identity" }),
				),
			)
			assert.strictEqual(direct._tag, "@maple/http/model-provider/ModelProviderValidationError")
			assert.include(direct.message, "base URL")
			const stored = yield* service.get(orgId)
			assert.strictEqual(stored.provider, "maple")

			// A gateway speaking the Anthropic protocol that verifies this deployment's JWKS is the
			// combination workload identity exists for.
			const gateway = yield* service.set(
				orgId,
				userId,
				request({
					provider: "anthropic",
					credential: "workload_identity",
					baseUrl: "https://models.example.test/anthropic",
				}),
			)
			assert.strictEqual(gateway.provider, "anthropic")
			assert.strictEqual(gateway.credential, "workload_identity")
			assert.isNull(gateway.keyHint)
		}).pipe(Effect.provide(makeLayer(testDb)))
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
