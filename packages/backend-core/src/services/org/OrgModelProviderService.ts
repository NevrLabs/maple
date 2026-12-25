import {
	IsoDateTimeString,
	ModelProviderDocument,
	ModelProviderFederationUnavailableError,
	ModelProviderPersistenceError,
	type ModelProviderUpdateRequest,
	ModelProviderValidationError,
} from "@maple/domain/http"
import {
	ModelCredential,
	ModelProtocol,
	ModelProvider,
	federationMatchesProvider,
	modelProviderFederates,
	modelProtocolFor,
	type ModelFederation,
} from "@maple/domain/model-provider"
import { MODEL_OIDC_AUDIENCE, modelOidcIssuer } from "@maple/domain/model-oidc"
import { type OrgId, type UserId } from "@maple/domain/http"
import * as PG from "@maple-dev/effect-orm/postgres"
import { OrgModelProviders, type OrgModelProviderRow } from "@maple/db/tables"
import { Clock, Context, DateTime, Effect, Layer, Option, Redacted, Schema, String as Str } from "effect"
import { Database } from "@maple/backend-platform/DatabaseLive"
import { makeDbExecute, makePersistenceErrorMapper } from "@maple/backend-platform/db-execute"
import { Env } from "@maple/backend-platform/Env"
import { openSecret, sealSecret, secretKeyringFromEnv } from "@maple/backend-platform/SecretBox"
import { modelProviderKeySlot } from "@maple/backend-platform/secret-slots"
import {
	MODEL_TOKEN_SECONDS,
	type OidcSigner,
	makeOidcSigner,
} from "@maple/backend-platform/oidc-signer"
import { modelOidcKey } from "./model-provider-choice"

const decodeIso = Schema.decodeUnknownSync(IsoDateTimeString)

const toPersistenceError = makePersistenceErrorMapper(
	ModelProviderPersistenceError,
	"Model provider persistence failure",
)

/**
 * What an AI turn needs to reach the org's endpoint. `None` from `resolveForRun` means Maple's own
 * account, which is also what a row that says `maple` reads as.
 */
export interface ResolvedModelProvider {
	/** The org the row belongs to: the federated token's subject names it, so a receiver can tell
	 * two organizations apart instead of trusting the platform wholesale. */
	readonly orgId: OrgId
	readonly provider: ModelProvider
	readonly protocol: ModelProtocol
	/** Absent: the provider's well-known endpoint. */
	readonly baseUrl: Option.Option<string>
	/** Absent: the provider's default model. */
	readonly model: Option.Option<string>
	readonly credential: ModelCredential
	/** The provider-side federation of a `workload_identity` row: what the provider's token exchange maps the token onto. */
	readonly federation: Option.Option<ModelFederation>
	/** Set for `api_key` only; a federated credential is minted per turn by {@link OrgModelProviderServiceApi.mintToken}. */
	readonly apiKey: Option.Option<Redacted.Redacted>
}

export interface OrgModelProviderServiceApi {
	readonly get: (orgId: OrgId) => Effect.Effect<ModelProviderDocument, ModelProviderPersistenceError>
	readonly set: (
		orgId: OrgId,
		userId: UserId,
		request: ModelProviderUpdateRequest,
	) => Effect.Effect<
		ModelProviderDocument,
		ModelProviderPersistenceError | ModelProviderValidationError | ModelProviderFederationUnavailableError
	>
	readonly remove: (orgId: OrgId) => Effect.Effect<ModelProviderDocument, ModelProviderPersistenceError>
	/** The org's choice, or `None` for Maple's own account. Never fails: a broken row is Maple's. */
	readonly resolveForRun: (orgId: OrgId) => Effect.Effect<Option.Option<ResolvedModelProvider>>
}

/** A URL the agent can dial: http(s) only, so a stored value cannot become another scheme. */
const isDialableUrl = (value: string): boolean => {
	if (!URL.canParse(value)) return false
	const url = new URL(value)
	return url.protocol === "https:" || url.protocol === "http:"
}

export class OrgModelProviderService extends Context.Service<
	OrgModelProviderService,
	OrgModelProviderServiceApi
>()("@maple/backend/services/OrgModelProviderService", {
	make: Effect.gen(function* () {
		const database = yield* Database
		const env = yield* Env
		const keyring = yield* secretKeyringFromEnv(
			env,
			(message) => new ModelProviderPersistenceError({ message }),
		)
		const dbExecute = makeDbExecute(database, "OrgModelProviderService", toPersistenceError)

		const loadRow = (orgId: OrgId) =>
			dbExecute((db) =>
				db.run(
					PG.from(OrgModelProviders)
						.select()
						.where(($) => [$.orgId.eq(orgId)])
						.limit(1),
				),
			).pipe(
				Effect.map((rows) => {
					const first = rows[0]
					return first === undefined ? Option.none<OrgModelProviderRow>() : Option.some(first)
				}),
			)

		const oidcKey = yield* modelOidcKey
		const signer = (
			issuer: string,
		): Effect.Effect<Option.Option<OidcSigner>, ModelProviderFederationUnavailableError> =>
			Option.match(oidcKey, {
				onNone: () => Effect.succeedNone,
				onSome: (key) =>
					makeOidcSigner(issuer, MODEL_OIDC_AUDIENCE, key, MODEL_TOKEN_SECONDS).pipe(
						Effect.catchTag("@maple/backend/integrations/AwsOidcKeyError", (error) =>
							Effect.fail(
								new ModelProviderFederationUnavailableError({
									message: `This deployment cannot sign workload identity tokens: ${error.message}`,
								}),
							),
						),
						Effect.asSome,
					),
			})

		// The issuer and audience are the deployment's public contract, so the page can hand them out
		// before the org has saved anything; absent only when this deployment cannot sign at all.
		const deploymentOidc = Option.isSome(oidcKey)
			? {
					issuer: modelOidcIssuer(env.MAPLE_API_BASE_URL),
					audience: MODEL_OIDC_AUDIENCE,
				}
			: { issuer: null, audience: null }

		const toDocument = (row: Option.Option<OrgModelProviderRow>): ModelProviderDocument =>
			Option.match(row, {
				onNone: () =>
					new ModelProviderDocument({
						provider: "maple",
						protocol: "openai",
						baseUrl: null,
						model: null,
						usesMapleAccount: true,
						credential: "api_key",
						keyHint: null,
						federation: null,
						oidcIssuer: deploymentOidc.issuer,
						oidcAudience: deploymentOidc.audience,
						updatedAt: null,
						updatedBy: null,
					}),
				onSome: (r) => {
					return new ModelProviderDocument({
						provider: r.provider,
						protocol: r.protocol ?? modelProtocolFor(r.provider),
						baseUrl: r.baseUrl,
						model: r.model,
						usesMapleAccount: false,
						credential: r.credential,
						keyHint: r.keyHint,
						federation: r.federation,
						oidcIssuer: deploymentOidc.issuer,
						oidcAudience: deploymentOidc.audience,
						updatedAt: decodeIso(DateTime.formatIso(DateTime.makeUnsafe(r.updatedAt))),
						updatedBy: r.updatedBy,
					})
				},
			})

		const get = Effect.fn("OrgModelProviderService.get")(function* (orgId: OrgId) {
			yield* Effect.annotateCurrentSpan({ orgId })
			const row = yield* loadRow(orgId)
			return toDocument(row)
		})

		const clear = (orgId: OrgId) =>
			dbExecute((db) => db.run(PG.deleteFrom(OrgModelProviders).where(($) => [$.orgId.eq(orgId)])))

		const set = Effect.fn("OrgModelProviderService.set")(function* (
			orgId: OrgId,
			userId: UserId,
			request: ModelProviderUpdateRequest,
		) {
			yield* Effect.annotateCurrentSpan({ orgId, provider: request.provider })
			// `maple` is the absence of a choice: the row goes away rather than storing a default.
			if (request.provider === "maple") {
				yield* clear(orgId)
				return toDocument(Option.none())
			}

			const provider = request.provider
			const credential: ModelCredential = request.credential ?? "api_key"
			const protocol: ModelProtocol =
				provider === "custom" ? (request.protocol ?? "openai") : modelProtocolFor(provider)
			const baseUrl = Str.trim(request.baseUrl ?? "")
			const model = Str.trim(request.model ?? "")

			if (provider === "custom" && baseUrl === "") {
				return yield* new ModelProviderValidationError({
					message: "A custom endpoint needs its base URL.",
				})
			}
			if (baseUrl !== "" && !isDialableUrl(baseUrl)) {
				return yield* new ModelProviderValidationError({
					message: "The base URL must be an http:// or https:// address.",
				})
			}
			// OpenRouter's credential is its key, held by the add-on's own table and validated there.
			if (provider === "openrouter" && credential !== "api_key") {
				return yield* new ModelProviderValidationError({
					message: "OpenRouter takes an API key; workload identity is not supported there.",
				})
			}
			if (provider === "openrouter" && baseUrl !== "") {
				return yield* new ModelProviderValidationError({
					message: "OpenRouter's endpoint is fixed; drop the base URL.",
				})
			}
			// A minted token reaches a model one of two ways: the provider exchanges it for its own
			// credential (the row names the provider-side rule and account), or an endpoint of the org's
			// own verifies it against this deployment's JWKS. One of the two, never both.
			const federation = request.federation
			if (credential === "workload_identity") {
				const name = provider === "anthropic" ? "Anthropic" : "OpenAI"
				const ownEndpoint = "an endpoint of your own that verifies this deployment's JWKS"
				if (provider === "custom") {
					if (baseUrl === "") {
						return yield* new ModelProviderValidationError({
							message: `Workload identity on a custom endpoint needs its base URL: ${ownEndpoint}.`,
						})
					}
					if (federation !== undefined) {
						return yield* new ModelProviderValidationError({
							message:
								"A custom endpoint verifies this deployment's JWKS itself; provider federation IDs do not apply.",
						})
					}
				} else if (modelProviderFederates(provider)) {
					if (federation === undefined && baseUrl === "") {
						return yield* new ModelProviderValidationError({
							message: `${name} workload identity needs the federation's IDs from its console, or ${ownEndpoint}.`,
						})
					}
					if (federation !== undefined && baseUrl !== "") {
						return yield* new ModelProviderValidationError({
							message: `Choose one for ${name}: its federation (leave the endpoint empty) or ${ownEndpoint}.`,
						})
					}
					if (federation !== undefined && !federationMatchesProvider(federation, provider)) {
						return yield* new ModelProviderValidationError({
							message: `${name} needs its own federation: ${
								provider === "anthropic"
									? "federation rule, organization and service account."
									: "identity provider and service account."
							}`,
						})
					}
				}
			}

			const issuer = modelOidcIssuer(env.MAPLE_API_BASE_URL)
			let sealed: { ciphertext: string; iv: string; tag: string } | undefined
			let keyHint: string | undefined
			if (credential === "workload_identity") {
				const available = yield* signer(issuer)
				if (Option.isNone(available)) {
					return yield* new ModelProviderFederationUnavailableError({
						message:
							"This deployment has no OIDC signing key, so workload identity cannot be used here. Paste an API key instead.",
					})
				}
			} else if (provider !== "openrouter") {
				const apiKey = Str.trim(request.apiKey ?? "")
				if (apiKey === "") {
					return yield* new ModelProviderValidationError({
						message: "This provider needs an API key, or choose workload identity.",
					})
				}
				if (apiKey.length > 512) {
					return yield* new ModelProviderValidationError({
						message: "That key is longer than any provider issues.",
					})
				}
				sealed = yield* sealSecret(
					keyring,
					modelProviderKeySlot,
					{ orgId },
					apiKey,
					(message) => new ModelProviderPersistenceError({ message }),
				)
				keyHint = Str.slice(-4)(apiKey)
			}

			const now = yield* Clock.currentTimeMillis
			const next = {
				provider,
				protocol: provider === "custom" ? protocol : null,
				baseUrl: baseUrl === "" ? null : baseUrl,
				model: model === "" ? null : model,
				credential,
				keyCiphertext: sealed?.ciphertext ?? null,
				keyIv: sealed?.iv ?? null,
				keyTag: sealed?.tag ?? null,
				keyHint: keyHint ?? null,
				federation: credential === "workload_identity" ? (federation ?? null) : null,
				updatedAt: now,
				updatedBy: userId,
			}
			yield* dbExecute((db) =>
				db.run(
					PG.insertInto(OrgModelProviders)
						.values({ orgId, createdAt: now, ...next })
						.onConflictDoUpdate({ target: ["orgId"], set: next }),
				),
			)
			const row = yield* loadRow(orgId)
			return toDocument(row)
		})

		const remove = Effect.fn("OrgModelProviderService.remove")(function* (orgId: OrgId) {
			yield* Effect.annotateCurrentSpan({ orgId })
			yield* clear(orgId)
			return toDocument(Option.none())
		})

		const resolveForRun = Effect.fn("OrgModelProviderService.resolveForRun")(
			function* (orgId: OrgId) {
				const row = yield* loadRow(orgId)
				if (Option.isNone(row)) return Option.none<ResolvedModelProvider>()
				const value = row.value
				const apiKey =
					value.credential === "api_key" &&
					value.keyCiphertext !== null &&
					value.keyIv !== null &&
					value.keyTag !== null
						? yield* openSecret(
								keyring,
								modelProviderKeySlot,
								{ orgId: value.orgId },
								{
									ciphertext: value.keyCiphertext,
									iv: value.keyIv,
									tag: value.keyTag,
								},
								(message) => new ModelProviderPersistenceError({ message }),
							).pipe(Effect.map((plaintext) => Option.some(Redacted.make(plaintext))))
						: Option.none<Redacted.Redacted>()
				return Option.some<ResolvedModelProvider>({
					orgId: value.orgId,
					provider: value.provider,
					protocol: value.protocol ?? modelProtocolFor(value.provider),
					baseUrl: Option.fromUndefinedOr(value.baseUrl ?? undefined),
					model: Option.fromUndefinedOr(value.model ?? undefined),
					credential: value.credential,
					apiKey,
					federation: Option.fromUndefinedOr(value.federation ?? undefined),
				})
			},
			(effect, orgId) =>
				effect.pipe(
					Effect.catchCause((cause) =>
						Effect.logError("Could not read the org's model provider; using Maple's").pipe(
							Effect.annotateLogs({ orgId, cause }),
							Effect.as(Option.none<ResolvedModelProvider>()),
						),
					),
				),
		)

		return { get, set, remove, resolveForRun }
	}),
}) {
	static readonly layer = Layer.effect(this, this.make)
}
