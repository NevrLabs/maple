import { Clock, Effect, Option, Redacted, Schema } from "effect"
import type { PrReviewFailureReason } from "@maple/domain/http"
import { MODEL_OIDC_AUDIENCE, modelOidcIssuer } from "@maple/domain/model-oidc"
import { type ModelFederation, ModelProvider } from "@maple/domain/model-provider"
import { MODEL_TOKEN_SECONDS, makeOidcSigner } from "../integrations/aws/oidc"
import { type ModelFederationExchangeError, liveExchange } from "./model-federation"
import type { ResolvedModelProvider } from "./OrgModelProviderService"

/**
 * A stored row that carries both routes, which no writer of this version produces: an older API
 * replacing the endpoint in place leaves the federation column as it was. Neither route may run,
 * since the exchanged credential would be sent to that endpoint.
 */
export class ModelProviderRowConflictError extends Schema.TaggedError<ModelProviderRowConflictError>()(
	"@maple/backend/services/org/ModelProviderRowConflictError",
	{
		message: Schema.String,
		provider: ModelProvider,
	},
) {}

/** Why a run could not get its model credential: the provider refused, could not be reached, or the row conflicts. */
export type ModelCredentialError = ModelFederationExchangeError | ModelProviderRowConflictError

/** What a run's failure to get its model credential is called where rows record reasons. */
export const credentialFailureReason = (error: ModelCredentialError): PrReviewFailureReason =>
	Schema.is(ModelProviderRowConflictError)(error)
		? "service_misconfigured"
		: // Not reached, rate limited, or its own side failing: retrying is the answer, not a new credential.
			error.status === undefined || error.status === 429 || error.status >= 500
			? "provider_unavailable"
			: "org_key_rejected"

/**
 * What a run needs to reach the org's endpoint, stated structurally so a provider package can take
 * it without this one depending on that package: a stored key or a token minted for the turn.
 */
export interface OrgModelCredential {
	readonly provider: Exclude<ResolvedModelProvider["provider"], "maple">
	readonly protocol: ResolvedModelProvider["protocol"]
	readonly baseUrl?: string
	readonly model?: string
	readonly credential: Redacted.Redacted
	/** Set when the credential is a token rather than a stored key: a bearer whatever the wire shape. */
	readonly isToken?: boolean
}

/** The two env values federation needs, read off a raw env record. */
export interface ModelOidcEnv {
	readonly MAPLE_AWS_OIDC_SIGNING_KEY: Option.Option<Redacted.Redacted>
	readonly MAPLE_API_BASE_URL: string
}

export const oidcEnvFrom = (env: Record<string, unknown>): ModelOidcEnv => {
	const key = env.MAPLE_AWS_OIDC_SIGNING_KEY
	const apiBaseUrl = env.MAPLE_API_BASE_URL
	return {
		MAPLE_API_BASE_URL: typeof apiBaseUrl === "string" ? apiBaseUrl : "",
		MAPLE_AWS_OIDC_SIGNING_KEY:
			typeof key === "string"
				? Option.some(Redacted.make(key))
				: Redacted.isRedacted(key)
					? Option.some(key as Redacted.Redacted)
					: Option.none(),
	}
}

/**
 * The org's provider as a model stack takes it, with the credential in hand.
 *
 * A federated row stores nothing, so the token is minted here, per run, from this deployment's
 * issuer. A row with a provider federation exchanges that token for the provider's own short-lived
 * credential (`exchange` is swapped only by tests); a custom endpoint verifies the token itself
 * against `{api}/oidc/models/jwks.json`. A deployment with no signing key yields `undefined`, so the
 * run falls back to Maple's account rather than failing; a provider that refuses the exchange fails
 * the run instead, because the org chose that row.
 */
export const choiceForRun = (
	resolved: ResolvedModelProvider,
	env: ModelOidcEnv,
	exchange: (
		federation: ModelFederation,
		assertion: Redacted.Redacted,
	) => Effect.Effect<Redacted.Redacted, ModelFederationExchangeError> = liveExchange,
): Effect.Effect<
	OrgModelCredential | undefined,
	ModelFederationExchangeError | ModelProviderRowConflictError
> =>
	Effect.gen(function* () {
		if (Option.isSome(resolved.federation) && Option.isSome(resolved.baseUrl)) {
			return yield* new ModelProviderRowConflictError({
				provider: resolved.provider,
				message:
					"The stored provider has both its federation and an endpoint; save the provider again, choosing one.",
			})
		}
		const credential: Option.Option<Redacted.Redacted> =
			resolved.credential === "workload_identity"
				? yield* Effect.gen(function* () {
						const signingKey = env.MAPLE_AWS_OIDC_SIGNING_KEY
						if (Option.isNone(signingKey)) return Option.none<Redacted.Redacted>()
						const signer = yield* makeOidcSigner(
							modelOidcIssuer(env.MAPLE_API_BASE_URL),
							MODEL_OIDC_AUDIENCE,
							signingKey.value,
							MODEL_TOKEN_SECONDS,
						)
						const now = yield* Clock.currentTimeMillis
						const token = yield* signer.mint(
							`org:${resolved.orgId}:${resolved.provider}:model`,
							now,
						)
						// A provider federation trades Maple's token for the provider's credential.
						const credential = Option.isSome(resolved.federation)
							? yield* exchange(resolved.federation.value, token)
							: token
						return Option.some(credential)
					}).pipe(
						Effect.catchTag("@maple/backend/integrations/AwsOidcKeyError", () =>
							Effect.succeed(Option.none<Redacted.Redacted>()),
						),
					)
				: resolved.apiKey

		if (Option.isNone(credential) || resolved.provider === "maple") return undefined
		return {
			provider: resolved.provider,
			protocol: resolved.protocol,
			...(Option.isSome(resolved.baseUrl) ? { baseUrl: resolved.baseUrl.value } : undefined),
			...(Option.isSome(resolved.model) ? { model: resolved.model.value } : undefined),
			credential: credential.value,
			...(resolved.credential === "workload_identity" ? { isToken: true } : undefined),
		}
	})
