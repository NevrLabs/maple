import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Redacted, String as Str } from "effect"
import { TestClock } from "effect/testing"
import { OrgId } from "@maple/primitives"
import type { ModelFederation } from "@maple/domain/model-provider"
import { MAPLE_TEST_OIDC_KEY } from "../integrations/aws/fake-aws"
import { ModelFederationExchangeError } from "./model-federation"
import {
	choiceForRun,
	credentialFailureReason,
	type ModelOidcEnv,
	ModelProviderRowConflictError,
	type OrgModelCredential,
	orgPaysItsWay,
	rideOutProvider,
} from "./model-provider-choice"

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
	federation: Option.none<ModelFederation>(),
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

	it.effect("a provider federation trades Maple's token for the provider's credential", () =>
		Effect.gen(function* () {
			let presented: Redacted.Redacted | undefined
			const choice = yield* choiceForRun(
				{
					...resolved("workload_identity"),
					baseUrl: Option.none<string>(),
					federation: Option.some({
						federationRuleId: "fdrl_1",
						organizationId: "o",
						serviceAccountId: "svac_1",
					}),
				},
				env,
				(_federation, assertion) =>
					Effect.sync(() => {
						presented = assertion
						return Redacted.make("sk-ant-oat01-exchanged")
					}),
			)
			// The model call carries the provider's token, still a bearer on either wire shape.
			expect(Redacted.value(choice?.credential ?? Redacted.make(""))).toBe("sk-ant-oat01-exchanged")
			expect(choice).toMatchObject({ provider: "anthropic", isToken: true })
			// What the provider verifies is Maple's token for this org, not a stored key.
			// SAFETY: a JWT payload is a JSON object.
			const payload = JSON.parse(
				Buffer.from(
					Str.split(Redacted.value(presented ?? Redacted.make("")), ".")[1] ?? "",
					"base64url",
				).toString(),
			) as Record<string, unknown>
			expect(payload).toMatchObject({
				aud: "maple-models",
				sub: "org:org_choice:anthropic:model",
				iss: "https://api.maple.test/oidc/models",
			})
		}),
	)

	it.effect("a refused exchange fails the run rather than falling back to Maple's account", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(
				choiceForRun(
					{
						...resolved("workload_identity"),
						baseUrl: Option.none<string>(),
						federation: Option.some({
							federationRuleId: "fdrl_x",
							organizationId: "o",
							serviceAccountId: "s",
						}),
					},
					env,
					() =>
						Effect.fail(
							new ModelFederationExchangeError({
								provider: "anthropic",
								status: 400,
								message: "no rule matches",
							}),
						),
				),
			)
			expect(error._tag).toBe("@maple/backend/services/org/ModelFederationExchangeError")
			expect(error.message).toBe("no rule matches")
		}),
	)

	it.effect("a stored row with both the federation and an endpoint runs neither", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(
				choiceForRun(
					{
						...resolved("workload_identity"),
						federation: Option.some({
							federationRuleId: "fdrl_1",
							organizationId: "o",
							serviceAccountId: "svac_1",
						}),
					},
					env,
					() => Effect.die("the exchange must not run"),
				),
			)
			expect(error._tag).toBe("@maple/backend/services/org/ModelProviderRowConflictError")
			expect(error.message).toContain("save the provider again")
		}),
	)

	it("a refusal, an unreachable provider and a conflicted row each have their reason", () => {
		const refused = new ModelFederationExchangeError({
			provider: "openai",
			status: 400,
			message: "no rule matches",
		})
		expect(credentialFailureReason(refused)).toBe("org_key_rejected")
		expect(
			credentialFailureReason(
				new ModelFederationExchangeError({ provider: "openai", message: "timed out" }),
			),
		).toBe("provider_unavailable")
		expect(
			credentialFailureReason(
				new ModelProviderRowConflictError({ provider: "openai", message: "both" }),
			),
		).toBe("service_misconfigured")
		// A rate limit or the provider's own outage is not a credential to replace.
		expect(
			credentialFailureReason(
				new ModelFederationExchangeError({ provider: "openai", status: 429, message: "slow down" }),
			),
		).toBe("provider_unavailable")
		expect(
			credentialFailureReason(
				new ModelFederationExchangeError({ provider: "openai", status: 503, message: "down" }),
			),
		).toBe("provider_unavailable")
		expect(
			credentialFailureReason(
				new ModelFederationExchangeError({ provider: "openai", status: 403, message: "no" }),
			),
		).toBe("org_key_rejected")
	})
})

describe("orgPaysItsWay", () => {
	it.effect("a stored key, or a token this deployment can mint, means the org pays its own way", () =>
		Effect.gen(function* () {
			expect(yield* orgPaysItsWay(resolved("api_key"), env)).toBe(true)
			expect(
				yield* orgPaysItsWay(
					{
						...resolved("workload_identity"),
						baseUrl: Option.none<string>(),
						federation: Option.some({
							federationRuleId: "fdrl_1",
							organizationId: "o",
							serviceAccountId: "svac_1",
						}),
					},
					env,
				),
			).toBe(true)
		}),
	)

	it.effect(
		"nothing to run on, Maple's own provider, or a row that may run on no route, pays nothing",
		() =>
			Effect.gen(function* () {
				const noKey = { ...resolved("api_key"), apiKey: Option.none<Redacted.Redacted>() }
				const federated = {
					...resolved("workload_identity"),
					baseUrl: Option.none<string>(),
					federation: Option.some({
						federationRuleId: "fdrl_1",
						organizationId: "o",
						serviceAccountId: "svac_1",
					}),
				}
				const withoutSigning = {
					...env,
					MAPLE_AWS_OIDC_SIGNING_KEY: Option.none<Redacted.Redacted>(),
				}
				const unusableSigning = {
					...env,
					MAPLE_AWS_OIDC_SIGNING_KEY: Option.some(Redacted.make("not a key")),
				}
				// Where no token can be minted the run falls back to Maple's account, so Maple pays.
				expect(yield* choiceForRun(federated, withoutSigning)).toBeUndefined()
				expect([
					yield* orgPaysItsWay(noKey, env),
					yield* orgPaysItsWay(federated, withoutSigning),
					yield* orgPaysItsWay(federated, unusableSigning),
					yield* orgPaysItsWay({ ...resolved("api_key"), provider: "maple" }, env),
					yield* orgPaysItsWay(
						{ ...federated, baseUrl: Option.some("https://gateway.example.test") },
						env,
					),
				]).toEqual([false, false, false, false, false])
			}),
	)
})

describe("rideOutProvider", () => {
	/**
	 * The retried credential, with the test clock moving a second at a time for exactly as long as
	 * it is waited on: the clock does not move on its own, and the waits (2, 4, 8, 16 seconds) are
	 * what is under test.
	 */
	const ride = <A, E>(credential: Effect.Effect<A, E>) =>
		Effect.scoped(
			Effect.gen(function* () {
				yield* Effect.forkScoped(
					Effect.forever(Effect.yieldNow.pipe(Effect.andThen(TestClock.adjust("1 second")))),
				)
				return yield* rideOutProvider(credential)
			}),
		)
	const down = () =>
		new ModelFederationExchangeError({ provider: "anthropic", status: 503, message: "down" })
	const federated = {
		...resolved("workload_identity"),
		baseUrl: Option.none<string>(),
		federation: Option.some({
			federationRuleId: "fdrl_1",
			organizationId: "o",
			serviceAccountId: "svac_1",
		}),
	}

	it.effect("a provider failing for its own reasons is asked again, and the run goes on", () =>
		Effect.gen(function* () {
			let asked = 0
			const choice = yield* ride(
				choiceForRun(federated, env, () => {
					asked += 1
					return asked <= 2 ? Effect.fail(down()) : Effect.succeed(Redacted.make("sk-ant...nged"))
				}),
			)
			expect(asked).toBe(3)
			expect(Redacted.value(choice?.credential ?? Redacted.make(""))).toBe("sk-ant...nged")
		}),
	)

	it.effect("a provider that keeps failing is given up on after five tries, as unavailable", () =>
		Effect.gen(function* () {
			let asked = 0
			const error = yield* Effect.flip(
				ride(
					choiceForRun(federated, env, () => {
						asked += 1
						return Effect.fail(down())
					}),
				),
			)
			expect([asked, credentialFailureReason(error)]).toEqual([5, "provider_unavailable"])
		}),
	)

	it.effect("a rejected credential is not retried: replacing it is the fix", () =>
		Effect.gen(function* () {
			let asked = 0
			const error = yield* Effect.flip(
				rideOutProvider(
					choiceForRun(federated, env, () => {
						asked += 1
						return Effect.fail(
							new ModelFederationExchangeError({
								provider: "anthropic",
								status: 403,
								message: "no",
							}),
						)
					}),
				),
			)
			expect([asked, credentialFailureReason(error)]).toEqual([1, "org_key_rejected"])
		}),
	)
})
