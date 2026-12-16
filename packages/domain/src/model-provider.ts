import { Schema, String as Str } from "effect"

/**
 * Where an org's AI turns get their model. `maple` is the deployment's own account and the default:
 * a provider row is only written when the org brings its own.
 */
export const ModelProvider = Schema.Literals(["maple", "openrouter", "openai", "anthropic", "custom"])
export type ModelProvider = typeof ModelProvider.Type

/**
 * The wire shape an endpoint speaks. Fixed providers have theirs; `custom` is where the org picks
 * one, so a gateway serving Claude's Messages API and one serving chat completions both fit.
 */
export const ModelProtocol = Schema.Literals(["openai", "anthropic"])
export type ModelProtocol = typeof ModelProtocol.Type

/** The shape each fixed provider speaks: only `custom` lets the org choose. */
export const modelProtocolFor = (provider: ModelProvider): ModelProtocol =>
	provider === "anthropic" ? "anthropic" : "openai"

/**
 * How the credential reaches the endpoint.
 *
 * `api_key` stores a sealed secret. `workload_identity` stores nothing: Maple mints a short-lived
 * OIDC token from `{api}/oidc/models` (see `@maple/domain/model-oidc`). A provider federates that
 * token into its own short-lived credential (`ModelFederation` names what its exchange needs); a
 * `custom` endpoint verifies the token itself against this deployment's JWKS.
 */
export const ModelCredential = Schema.Literals(["api_key", "workload_identity"])
export type ModelCredential = typeof ModelCredential.Type

/**
 * Anthropic's side of workload identity federation: the rule and accounts its token exchange maps
 * Maple's token onto (Claude Console, Workload identity). Identifiers, not secrets.
 */
/** A federation ID as the provider's console issued it: present, and not blanks. Decoded as given. */
const FederationId = Schema.String.pipe(
	Schema.refine((id): id is string => Str.trim(id) !== "", { message: "a federation ID, not blanks" }),
)

export const AnthropicFederation = Schema.Struct({
	federationRuleId: FederationId,
	organizationId: FederationId,
	serviceAccountId: FederationId,
	/** Required when the rule covers all workspaces or more than one; optional when it covers exactly one. */
	workspaceId: Schema.optionalKey(FederationId),
})
export type AnthropicFederation = typeof AnthropicFederation.Type

/**
 * OpenAI's side of workload identity federation: the provider and service account its token exchange
 * maps Maple's token onto.
 */
export const OpenAiFederation = Schema.Struct({
	identityProviderId: FederationId,
	serviceAccountId: FederationId,
})
export type OpenAiFederation = typeof OpenAiFederation.Type

/** The provider-side half of workload identity, one shape per provider that federates. */
export const ModelFederation = Schema.Union([AnthropicFederation, OpenAiFederation])
export type ModelFederation = typeof ModelFederation.Type

/** A credential an endpoint cannot be reached without. `maple` needs none: the deployment has one. */
export const modelProviderNeedsCredential = (provider: ModelProvider): boolean => provider !== "maple"

/** Only `custom` carries an endpoint and a protocol of its own; the rest are well-known. */
export const modelProviderIsCustom = (provider: ModelProvider): boolean => provider === "custom"

/** The providers whose own token exchange federates Maple's token; `custom` verifies it itself. */
export const modelProviderFederates = (provider: ModelProvider): boolean =>
	provider === "anthropic" || provider === "openai"

/** Whether a federation record is the one its provider's exchange reads. */
export const federationMatchesProvider = (federation: ModelFederation, provider: ModelProvider): boolean =>
	(provider === "anthropic" && Schema.is(AnthropicFederation)(federation)) ||
	(provider === "openai" && Schema.is(OpenAiFederation)(federation))
