import { describe, expect, it } from "@effect/vitest"
import { Effect, Redacted } from "effect"
import { TestClock } from "effect/testing"
import { FetchHttpClient } from "effect/http"
import { liveExchange } from "./model-federation"

interface Captured {
	readonly url: string
	readonly body: Record<string, unknown>
}

/** `liveExchange` against a fetch that records the request and answers what the provider would. */
const capture = (status: number, answer: unknown) => {
	const requests: Captured[] = []
	const fakeFetch: typeof globalThis.fetch = async (input, init) => {
		requests.push({
			url: input instanceof Request ? input.url : input.toString(),
			// SAFETY: the request body is JSON written by the exchange under test.
			body: JSON.parse(await new Response(init?.body ?? "{}").text()) as Record<string, unknown>,
		})
		return new Response(JSON.stringify(answer), {
			status,
			headers: { "content-type": "application/json" },
		})
	}
	return { requests, fakeFetch }
}

const assertion = () => Redacted.make("maple.header.payload")

describe("model federation exchange", () => {
	it.effect("Anthropic: Maple's token is the jwt-bearer assertion, with the row's rule and accounts", () =>
		Effect.gen(function* () {
			const { requests, fakeFetch } = capture(200, {
				access_token: "sk-ant-oat01-exchanged",
				expires_in: 600,
			})
			const token = yield* liveExchange(
				{
					federationRuleId: "fdrl_1",
					organizationId: "org-uuid",
					serviceAccountId: "svac_1",
				},
				assertion(),
			).pipe(Effect.provideService(FetchHttpClient.Fetch, fakeFetch))
			expect(Redacted.value(token)).toBe("sk-ant-oat01-exchanged")
			expect(requests[0]?.url).toBe("https://api.anthropic.com/v1/oauth/token")
			expect(requests[0]?.body).toEqual({
				grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
				assertion: "maple.header.payload",
				federation_rule_id: "fdrl_1",
				organization_id: "org-uuid",
				service_account_id: "svac_1",
			})
		}),
	)

	it.effect("Anthropic: a workspace goes along only when the rule needs one", () =>
		Effect.gen(function* () {
			const { requests, fakeFetch } = capture(200, { access_token: "t" })
			yield* liveExchange(
				{
					federationRuleId: "fdrl_1",
					organizationId: "o",
					serviceAccountId: "svac_1",
					workspaceId: "wrkspc_1",
				},
				assertion(),
			).pipe(Effect.provideService(FetchHttpClient.Fetch, fakeFetch))
			expect(requests[0]?.body).toMatchObject({ workspace_id: "wrkspc_1" })
		}),
	)

	it.effect("OpenAI: a token exchange naming the identity provider and service account", () =>
		Effect.gen(function* () {
			const { requests, fakeFetch } = capture(200, {
				access_token: "oa-exchanged",
				token_type: "Bearer",
			})
			const token = yield* liveExchange(
				{ identityProviderId: "wip_1", serviceAccountId: "sa_1" },
				assertion(),
			).pipe(Effect.provideService(FetchHttpClient.Fetch, fakeFetch))
			expect(Redacted.value(token)).toBe("oa-exchanged")
			expect(requests[0]?.url).toBe("https://auth.openai.com/oauth/token")
			expect(requests[0]?.body).toEqual({
				grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
				subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
				subject_token: "maple.header.payload",
				identity_provider_id: "wip_1",
				service_account_id: "sa_1",
			})
		}),
	)

	it.effect("a refusal names the provider, the status and the provider's reason, never the token", () =>
		Effect.gen(function* () {
			const { fakeFetch } = capture(400, {
				error: "invalid_grant",
				error_description: "no rule matches",
			})
			const error = yield* Effect.flip(
				liveExchange(
					{ federationRuleId: "fdrl_x", organizationId: "o", serviceAccountId: "s" },
					assertion(),
				).pipe(Effect.provideService(FetchHttpClient.Fetch, fakeFetch)),
			)
			expect(error._tag).toBe("@maple/backend/services/org/ModelFederationExchangeError")
			expect(error.provider).toBe("anthropic")
			expect(error.status).toBe(400)
			expect(error.message).toContain("Anthropic refused the workload identity exchange (HTTP 400)")
			expect(error.message).toContain("no rule matches")
			expect(error.message).not.toContain("maple.header.payload")
		}),
	)

	it.effect("an answer without a token is a failure, not an empty credential", () =>
		Effect.gen(function* () {
			const { fakeFetch } = capture(200, { token_type: "Bearer" })
			const error = yield* Effect.flip(
				liveExchange({ identityProviderId: "wip_1", serviceAccountId: "sa_1" }, assertion()).pipe(
					Effect.provideService(FetchHttpClient.Fetch, fakeFetch),
				),
			)
			expect(error._tag).toBe("@maple/backend/services/org/ModelFederationExchangeError")
			expect(error.message).toContain("unexpected shape")
		}),
	)
	it.effect("a provider that answers its headers and then stalls is cut off by the same deadline", () =>
		Effect.gen(function* () {
			let answered: (() => void) | undefined
			const began = new Promise<void>((resolve) => {
				answered = resolve
			})
			// Headers at once; a body that never ends.
			const stalled: typeof globalThis.fetch = async () => {
				answered?.()
				return new Response(
					new ReadableStream<Uint8Array>({
						start(controller) {
							controller.enqueue(new TextEncoder().encode('{"access_token":'))
						},
					}),
					{ status: 200, headers: { "content-type": "application/json" } },
				)
			}
			const [error] = yield* Effect.all(
				[
					liveExchange({ identityProviderId: "wip_1", serviceAccountId: "sa_1" }, assertion()).pipe(
						Effect.provideService(FetchHttpClient.Fetch, stalled),
						Effect.flip,
					),
					// The request went out, so the deadline is running; the clock, not the wall, moves it.
					Effect.promise(() => began).pipe(Effect.andThen(TestClock.adjust("16 seconds"))),
				],
				{ concurrency: 2 },
			)
			expect(error._tag).toBe("@maple/backend/services/org/ModelFederationExchangeError")
			expect(error.message).toContain("timed out")
		}),
	)
})
