import { Clock, Effect, Number as Num, Option, Redacted, Schedule, Schema } from "effect"
import type { PrReviewFailureReason } from "@maple/domain/http"
import { MODEL_OIDC_AUDIENCE, modelOidcIssuer } from "@maple/domain/model-oidc"
import { optionalRedacted } from "@maple/infra/config-helpers"
import { readOptionalConfig } from "@maple/backend-platform/config-read"
import { type ModelFederation, ModelProvider } from "@maple/domain/model-provider"
import { MODEL_TOKEN_SECONDS, makeOidcSigner, type OidcSigner } from "@maple/backend-platform/oidc-signer"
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

/**
 * How long a run waits out a provider that is refusing for its own reasons (not reached, rate
 * limited, failing) before it is failed for it: half a minute, so a blip costs a delay and not the
 * review. A rejected credential is never retried: replacing it is the fix.
 */
export const rideOutProvider = <A, E extends ModelCredentialError, R>(
	credential: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
	credential.pipe(
		Effect.retry({
			times: 4,
			schedule: Schedule.exponential("2 seconds"),
			while: (error) => credentialFailureReason(error) === "provider_unavailable",
		}),
	)

/**
 * How long a credential in hand answers model requests before it is traded for a new one: ten
 * minutes, under half the lifetime of the shortest token Maple mints, so a request begun at the end
 * of it still carries a live one. A run's many requests do not each trade.
 */
export const CREDENTIAL_REUSE_MS = 600_000

/**
 * The org's token as each model request takes it: the one in hand while it is young, a fresh trade
 * once it is not, and none when the row no longer resolves to a credential. Read inside the
 * request, so a run that only replays recorded work trades for nothing, and one that outlives its
 * first token never presents it past its lifetime.
 */
interface TokenInHand {
	/** None once a trade found the row gone: nothing is reused, and the next request asks again. */
	readonly credential: Redacted.Redacted | undefined
	readonly since: number
}

export const renewingCredential = (
	choice: Effect.Effect<OrgModelCredential | undefined, ModelCredentialError>,
	first: Redacted.Redacted,
	now: Effect.Effect<number> = Clock.currentTimeMillis,
): Effect.Effect<() => Effect.Effect<Redacted.Redacted | undefined, ModelCredentialError>> =>
	Effect.map(now, (acquiredAt) => {
		let held: TokenInHand = { credential: first, since: acquiredAt }
		const renewed = (next: TokenInHand): Redacted.Redacted | undefined => {
			held = next
			return held.credential
		}
		return () =>
			Effect.gen(function* () {
				const at = yield* now
				if (held.credential !== undefined && Num.subtract(at, held.since) < CREDENTIAL_REUSE_MS)
					return held.credential
				const next = yield* rideOutProvider(choice)
				return renewed({ credential: next?.credential, since: at })
			})
	})

/** The deployment's signing key for model tokens; unset where the deployment cannot federate. */
export const modelOidcKey = readOptionalConfig(optionalRedacted("MAPLE_AWS_OIDC_SIGNING_KEY"))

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
 * The deployment's signer for model tokens, or none where its key is missing or unusable: such a
 * deployment runs the org's workload identity on Maple's account rather than failing.
 */
const mintingSigner = (env: ModelOidcEnv): Effect.Effect<Option.Option<OidcSigner>> =>
	Option.isNone(env.MAPLE_AWS_OIDC_SIGNING_KEY)
		? Effect.succeedNone
		: makeOidcSigner(
				modelOidcIssuer(env.MAPLE_API_BASE_URL),
				MODEL_OIDC_AUDIENCE,
				env.MAPLE_AWS_OIDC_SIGNING_KEY.value,
				MODEL_TOKEN_SECONDS,
			).pipe(
				Effect.asSome,
				Effect.catchTag("@maple/backend/integrations/AwsOidcKeyError", () => Effect.succeedNone),
			)

/**
 * Maple's token for the org's row, traded for the provider's credential where the row federates;
 * none where this deployment cannot mint.
 */
const mintedCredential = (
	resolved: ResolvedModelProvider,
	env: ModelOidcEnv,
	exchange: (
		federation: ModelFederation,
		assertion: Redacted.Redacted,
	) => Effect.Effect<Redacted.Redacted, ModelFederationExchangeError>,
): Effect.Effect<Option.Option<Redacted.Redacted>, ModelFederationExchangeError> =>
	Effect.gen(function* () {
		const signer = yield* mintingSigner(env)
		if (Option.isNone(signer)) return Option.none<Redacted.Redacted>()
		const now = yield* Clock.currentTimeMillis
		const token = yield* signer.value.mint(`org:${resolved.orgId}:${resolved.provider}:model`, now).pipe(
			Effect.asSome,
			Effect.catchTag("@maple/backend/integrations/AwsOidcKeyError", () => Effect.succeedNone),
		)
		if (Option.isNone(token)) return Option.none<Redacted.Redacted>()
		// A provider federation trades Maple's token for the provider's credential.
		const credential = Option.isSome(resolved.federation)
			? yield* exchange(resolved.federation.value, token.value)
			: token.value
		return Option.some(credential)
	})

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
		if (resolved.provider === "maple") return undefined
		const credential: Option.Option<Redacted.Redacted> =
			resolved.credential === "workload_identity"
				? yield* mintedCredential(resolved, env, exchange)
				: resolved.apiKey
		if (Option.isNone(credential)) return undefined
		return {
			provider: resolved.provider,
			protocol: resolved.protocol,
			...(Option.isSome(resolved.baseUrl) ? { baseUrl: resolved.baseUrl.value } : undefined),
			...(Option.isSome(resolved.model) ? { model: resolved.model.value } : undefined),
			credential: credential.value,
			...(resolved.credential === "workload_identity" ? { isToken: true } : undefined),
		}
	})
