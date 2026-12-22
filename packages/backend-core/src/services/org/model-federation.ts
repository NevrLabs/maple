import { Duration, Effect, Option, Redacted, Schema, String as Str } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { AnthropicFederation, type ModelFederation, ModelProvider } from "@maple/domain/model-provider"

/**
 * A provider refused (or could not process) the workload identity exchange. The row is a choice
 * the org made, so a run fails on this rather than falling back to Maple's own account.
 */
export class ModelFederationExchangeError extends Schema.TaggedError<ModelFederationExchangeError>()(
	"@maple/backend/services/org/ModelFederationExchangeError",
	{
		message: Schema.String,
		provider: ModelProvider,
		status: Schema.optionalKey(Schema.Number),
	},
) {}

/** The provider's answer to a successful exchange, RFC 6749 §5.1; only the token is used. */
const TokenResponse = Schema.Struct({
	access_token: Schema.String,
	expires_in: Schema.optionalKey(Schema.Number),
})

const ANTHROPIC_TOKEN_URL = "https://api.anthropic.com/v1/oauth/token"
const OPENAI_TOKEN_URL = "https://auth.openai.com/oauth/token"

/**
 * What each provider's token exchange reads. Both take Maple's freshly minted token as the
 * assertion and treat a presented token as single-use, so every exchange mints its own.
 */
const exchangeRequest = (
	federation: ModelFederation,
	assertion: string,
): { readonly url: string; readonly body: Record<string, string> } =>
	Schema.is(AnthropicFederation)(federation)
		? {
				url: ANTHROPIC_TOKEN_URL,
				body: {
					grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
					assertion,
					federation_rule_id: federation.federationRuleId,
					organization_id: federation.organizationId,
					service_account_id: federation.serviceAccountId,
					...Option.match(Option.fromUndefinedOr(federation.workspaceId), {
						onNone: () => undefined,
						onSome: (workspaceId) => ({ workspace_id: workspaceId }),
					}),
				},
			}
		: {
				url: OPENAI_TOKEN_URL,
				body: {
					grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
					subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
					subject_token: assertion,
					identity_provider_id: federation.identityProviderId,
					service_account_id: federation.serviceAccountId,
				},
			}

/**
 * Exchange Maple's OIDC token for the provider's short-lived credential, which the model call
 * then carries as its bearer. The provider verifies the token against the issuer the org
 * registered in its console and maps it to the service account the row names.
 */
export const exchangeFederatedToken = Effect.fn("exchangeFederatedToken")(function* (
	http: HttpClient.HttpClient,
	federation: ModelFederation,
	assertion: Redacted.Redacted,
) {
	const provider: ModelProvider = Schema.is(AnthropicFederation)(federation) ? "anthropic" : "openai"
	const name = provider === "anthropic" ? "Anthropic" : "OpenAI"
	const { url, body } = exchangeRequest(federation, Redacted.value(assertion))
	const fail = (message: string, status?: number) =>
		new ModelFederationExchangeError({
			provider,
			message,
			...Option.match(Option.fromUndefinedOr(status), {
				onNone: () => undefined,
				onSome: (status) => ({ status }),
			}),
		})
	// One deadline for the whole exchange, the body read included: a provider that answers its
	// headers and then stalls must not hold the run past it.
	const answer = yield* Effect.gen(function* () {
		const response = yield* http.execute(
			HttpClientRequest.post(url).pipe(HttpClientRequest.bodyJsonUnsafe(body)),
		)
		yield* Effect.annotateCurrentSpan({ "http.response.status_code": response.status })
		if (response.status < 200 || response.status >= 300) {
			const text = yield* response.text.pipe(Effect.orElseSucceed(() => ""))
			// The provider's error body names the cause (an unknown rule, a mismatched claim); the
			// token itself never appears in it.
			return yield* fail(
				`${name} refused the workload identity exchange (HTTP ${response.status}): ${Str.slice(0, 300)(text)}`,
				response.status,
			)
		}
		const token = yield* response.json.pipe(
			Effect.flatMap(Schema.decodeUnknownEffect(TokenResponse)),
			Effect.mapError(() => fail(`${name}'s token exchange answered in an unexpected shape`)),
		)
		return Redacted.make(token.access_token)
	}).pipe(
		Effect.mapError((error) =>
			Schema.is(ModelFederationExchangeError)(error)
				? error
				: fail(`${name}'s token exchange could not be completed: ${error.message}`),
		),
		Effect.timeoutOrElse({
			duration: Duration.seconds(15),
			orElse: () => Effect.fail(fail(`${name}'s token exchange timed out`)),
		}),
		// Client-kind so the service map draws the provider as a dependency.
		Effect.withSpan("Model workload identity exchange", {
			kind: "client",
			attributes: { "peer.service": provider },
		}),
	)
	return answer
})

/** The exchange as a run performs it: its own fetch client, so no caller has to carry one. */
export const liveExchange = (federation: ModelFederation, assertion: Redacted.Redacted) =>
	Effect.gen(function* () {
		const http = yield* HttpClient.HttpClient
		return yield* exchangeFederatedToken(http, federation, assertion)
	}).pipe(
		// oxlint-disable-next-line effecttsgo/strict-effect-provide -- the exchange is its own entry point: its client never becomes a caller requirement
		Effect.provide(FetchHttpClient.layer),
	)
