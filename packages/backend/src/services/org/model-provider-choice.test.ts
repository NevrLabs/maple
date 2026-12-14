import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Redacted } from "effect"
import { OrgId } from "@maple/primitives"
import { MAPLE_TEST_OIDC_KEY } from "../integrations/aws/fake-aws"
import { choiceForRun, type ModelOidcEnv, type OrgModelCredential } from "./model-provider-choice"

const env: ModelOidcEnv = {
	MAPLE_AWS_OIDC_SIGNING_KEY: Option.some(Redacted.make(MAPLE_TEST_OIDC_KEY.privateKey)),
	MAPLE_API_BASE_URL: "https://api.maple.test",
}

const resolved = (credential: "api_key" | "workload_identity"): Parameters<typeof choiceForRun>[0] => ({
	orgId: OrgId.make("org_choice"),
	provider: "anthropic",
	protocol: "anthropic",
	baseUrl: Option.some("https://gateway.example.test"),
	model: Option.none<string>(),
	credential,
	apiKey: Option.some(Redacted.make("sk-stored")),
})

describe("choiceForRun", () => {
	it.effect("a federated row's credential is a token: a bearer whatever the wire shape", () =>
		Effect.gen(function* () {
			const choice: OrgModelCredential | undefined = yield* choiceForRun(
				resolved("workload_identity"),
				env,
			)
			expect(choice).toMatchObject({
				provider: "anthropic",
				baseUrl: "https://gateway.example.test",
				isToken: true,
			})
			// Minted, not the stored key: the row has none.
			expect(Redacted.value(choice?.credential ?? Redacted.make(""))).toContain(".")
			expect(Redacted.value(choice?.credential ?? Redacted.make(""))).not.toBe("sk-stored")
		}),
	)

	it.effect("a stored key is not marked as a token", () =>
		Effect.gen(function* () {
			const choice = yield* choiceForRun(resolved("api_key"), env)
			expect(choice).not.toHaveProperty("isToken")
			expect(Redacted.value(choice?.credential ?? Redacted.make(""))).toBe("sk-stored")
		}),
	)
})
