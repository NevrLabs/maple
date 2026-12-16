// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/** The AI tab's props, Model and messages: the model provider, auto-triage and its daily ceilings. */
import { UiSchema } from "effect/ui"
import type {
	AiTriageSettingsDocument,
	ModelProviderDocument,
	OpenRouterKeyDocument,
} from "@maple/domain/http"
import * as Policy from "@maple/domain/policy"
import { AnthropicFederation, OpenAiFederation } from "@maple/domain/model-provider"
import type { LoadFailure } from "@maple/views/data/load-failure"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { latestValueOf as valueOf } from "../../../queries/result"

/**
 * Who runs the models: Maple's account, the OpenRouter add-on, or the org's own endpoint — an
 * OpenAI- or Anthropic-shaped URL, with a stored key or a federation token.
 */
export const Provider = Schema.Literals(["managed", "openrouter", "openai", "anthropic", "custom"])
export type Provider = typeof Provider.Type

/** The two daily ceilings as typed, `null` while the form shows the saved values. */
export const LimitsDraft = Schema.Struct({ maxRunsPerDay: Schema.String, maxPassesPerDay: Schema.String })
export type LimitsDraft = typeof LimitsDraft.Type

export const LimitField = Schema.Literals(["maxRunsPerDay", "maxPassesPerDay"])
export type LimitField = typeof LimitField.Type

export const KeyWrite = Schema.Literals(["Idle", "Saving", "Removing"])

/** Only `custom` lets the org choose the wire shape; the fixed providers imply it. */
export const ModelProtocol = Schema.Literals(["openai", "anthropic"])
export type ModelProtocol = typeof ModelProtocol.Type

export const CredentialMode = Schema.Literals(["api_key", "workload_identity"])
export type CredentialMode = typeof CredentialMode.Type

/** The provider-side federation IDs a `workload_identity` card collects; empty means absent. */
export const FEDERATION_FIELDS = [
	"federationRuleId",
	"organizationId",
	"serviceAccountId",
	"workspaceId",
	"identityProviderId",
] as const

export const ProviderField = Schema.Literals(["baseUrl", "model", "apiKey", ...FEDERATION_FIELDS])
export type ProviderField = typeof ProviderField.Type

/** The own-endpoint form, kept while a card is open. */
export const ProviderDraft = Schema.Struct({
	baseUrl: Schema.String,
	model: Schema.String,
	federationRuleId: Schema.String,
	organizationId: Schema.String,
	serviceAccountId: Schema.String,
	workspaceId: Schema.String,
	identityProviderId: Schema.String,
	apiKey: Schema.String,
	credential: CredentialMode,
	protocol: ModelProtocol,
})
export type ProviderDraft = typeof ProviderDraft.Type
export type KeyWrite = typeof KeyWrite.Type

export const AiTabProps = Schema.Struct({
	orgId: Schema.String,
	grants: Schema.Array(Policy.PermissionName),
	/** Orgs outside the auto-triage rollout see the teaser. */
	isTriageAvailable: Schema.Boolean,
})
export type AiTabProps = typeof AiTabProps.Type

export const AiTabModel = Schema.Struct({
	/** A pick only opens a card; the provider changes when a key is saved or removed. */
	picked: Schema.NullOr(Provider),
	isReplacing: Schema.Boolean,
	/** The card whose draft was edited: a saved row seeds its own card again only once the edits belong to another card, so fields an administrator cleared on purpose stay cleared and the committed values are not reseeded from a stale row. */
	draftEditedFor: Schema.NullOr(Provider),
	keyDraft: Schema.String,
	isKeyFocused: Schema.Boolean,
	isKeyTouched: Schema.Boolean,
	/** The one key write in flight: a save and a remove never overlap. */
	keyWrite: KeyWrite,
	/** The one provider write in flight, shared by every own-endpoint card. */
	providerWrite: KeyWrite,
	providerDraft: ProviderDraft,
	isRemoveOpen: Schema.Boolean,
	/** The confirm before attaching the OpenRouter add-on, and the attach in flight. */
	isAddOnOpen: Schema.Boolean,
	isAttachingAddOn: Schema.Boolean,
	isToggling: Schema.Boolean,
	limits: Schema.NullOr(LimitsDraft),
	/** After a save, the saved ceilings it started from: the edits show until the refetch moves off them. */
	committedOver: Schema.NullOr(LimitsDraft),
	isSavingLimits: Schema.Boolean,
	isAdvancedOpen: Schema.Boolean,
})
export type AiTabModel = typeof AiTabModel.Type

export const AI_TAB_ENTRY: AiTabModel = {
	picked: null,
	isReplacing: false,
	draftEditedFor: null,
	keyDraft: "",
	isKeyFocused: false,
	isKeyTouched: false,
	keyWrite: "Idle",
	providerWrite: "Idle",
	providerDraft: {
		baseUrl: "",
		model: "",
		federationRuleId: "",
		organizationId: "",
		serviceAccountId: "",
		workspaceId: "",
		identityProviderId: "",
		apiKey: "",
		credential: "api_key",
		protocol: "openai",
	},
	isRemoveOpen: false,
	isAddOnOpen: false,
	isAttachingAddOn: false,
	isToggling: false,
	limits: null,
	committedOver: null,
	isSavingLimits: false,
	isAdvancedOpen: false,
}

const failed = { error: Schema.String }

export const AiTabMessage = UiSchema.TaggedEnum({
	ClickedRetryKey: {},
	ClickedRetryTriage: {},
	PickedProvider: { provider: Provider },
	PickedCredential: { credential: CredentialMode },
	PickedProtocol: { protocol: ModelProtocol },
	ChangedProviderField: { field: ProviderField, value: Schema.String },
	SubmittedProvider: {},
	SavedProvider: {},
	FailedSaveProvider: failed,
	ClickedRemoveProvider: {},
	RemovedProvider: {},
	FailedRemoveProvider: failed,
	/** An arrow key moved the radio: pick it and focus it. */
	MovedProvider: { provider: Provider, id: Schema.String },
	CompletedFocusProvider: {},
	ClickedReplace: {},
	ClickedCancelReplace: {},
	ChangedKey: { value: Schema.String },
	FocusedKey: {},
	BlurredKey: {},
	SubmittedKey: {},
	SavedKey: {},
	FailedSaveKey: failed,
	ClickedRemoveKey: {},
	ClosedRemove: {},
	ClickedConfirmRemove: {},
	RemovedKey: {},
	FailedRemoveKey: failed,
	ClickedAddOn: {},
	ClosedAddOn: {},
	ClickedConfirmAddOn: {},
	AttachedAddOn: { paymentUrl: Schema.NullOr(Schema.String) },
	FailedAttachAddOn: failed,
	ToggledTriage: {},
	ToggledTriageTo: { isEnabled: Schema.Boolean },
	FailedToggleTriage: failed,
	ChangedLimit: { field: LimitField, value: Schema.String },
	ToggledAdvanced: {},
	ClickedDiscardLimits: {},
	ClickedSaveLimits: {},
	SavedLimits: {},
	FailedSaveLimits: failed,
	/** The refetch after a save moved off the saved base or reached the edits: the edits go. */
	SettledLimits: {},
})
export type AiTabMessage = typeof AiTabMessage.Type

export type AiQueries = Readonly<{
	key: AsyncResult.AsyncResult<OpenRouterKeyDocument, LoadFailure>
	triage: AsyncResult.AsyncResult<AiTriageSettingsDocument, LoadFailure>
	/** The org's own endpoint row: `maple` when it runs on Maple's account. */
	provider: AsyncResult.AsyncResult<ModelProviderDocument, LoadFailure>
}>

export type AiCtx = Readonly<{ model: AiTabModel; props: AiTabProps; queries: AiQueries }>

export { valueOf }

/** The read failed and holds no earlier answer. */
export const failureOf = <A, E>(result: AsyncResult.AsyncResult<A, E>): E | null =>
	AsyncResult.isFailure(result) && Option.isNone(result.previousSuccess)
		? Option.getOrNull(AsyncResult.error(result))
		: null

export const isKeyInUse = (queries: Pick<AiQueries, "key">): boolean => {
	const key = valueOf(queries.key)
	return key !== null && key.entitled && key.configured
}

/** The named provider a saved row is, or null for Maple managed. */
export const savedProviderOf = (row: ModelProviderDocument | null): Provider | null =>
	row === null || row.provider === "maple" ? null : row.provider

/**
 * The own-endpoint draft as its card shows it. A saved row's card is selected before any click names
 * it, so until then it shows what is stored: a change typed there keeps the rest instead of blanking
 * it. The stored key is never echoed back, so an API-key row asks for the key again on a save.
 * A draft kept across cards shows on another card without its federation IDs (they are one
 * provider's, and the service-account field is shared by name); the owner's card shows them all.
 */
export const providerDraftOf = (model: AiTabModel, row: ModelProviderDocument | null): ProviderDraft =>
	model.picked === null && row !== null && row.provider !== "maple"
		? {
				baseUrl: row.baseUrl ?? "",
				model: row.model ?? "",
				federationRuleId: "",
				organizationId: "",
				serviceAccountId: "",
				workspaceId: "",
				identityProviderId: "",
				...(Schema.is(AnthropicFederation)(row.federation)
					? {
							federationRuleId: row.federation.federationRuleId,
							organizationId: row.federation.organizationId,
							serviceAccountId: row.federation.serviceAccountId,
							workspaceId: row.federation.workspaceId ?? "",
						}
					: Schema.is(OpenAiFederation)(row.federation)
						? {
								identityProviderId: row.federation.identityProviderId,
								serviceAccountId: row.federation.serviceAccountId,
							}
						: {}),
				apiKey: "",
				credential: row.credential,
				protocol: row.protocol,
			}
		: model.picked === model.draftEditedFor
			? model.providerDraft
			: {
					// Shown on a card that is not the draft's owner: no federation IDs, since they are one
					// provider's and the service-account field is shared by name.
					...model.providerDraft,
					federationRuleId: "",
					organizationId: "",
					serviceAccountId: "",
					workspaceId: "",
					identityProviderId: "",
				}

const savedLimitsOf = (triage: AiTriageSettingsDocument): LimitsDraft => ({
	maxRunsPerDay: String(triage.maxRunsPerDay),
	maxPassesPerDay: String(triage.maxPassesPerDay),
})

export const savedLimits = (queries: Pick<AiQueries, "triage">): LimitsDraft | null => {
	const triage = valueOf(queries.triage)
	return triage === null ? null : savedLimitsOf(triage)
}

/** The draft the form shows: the edits, else the saved ceilings. */
export const limitsDraftOf = (model: AiTabModel, queries: Pick<AiQueries, "triage">): LimitsDraft =>
	model.limits ?? savedLimits(queries) ?? { maxRunsPerDay: "", maxPassesPerDay: "" }

const sameLimits = (a: LimitsDraft, b: LimitsDraft) =>
	a.maxRunsPerDay === b.maxRunsPerDay && a.maxPassesPerDay === b.maxPassesPerDay

export const isLimitsDirty = (model: AiTabModel, queries: Pick<AiQueries, "triage">): boolean => {
	const saved = savedLimits(queries)
	return (
		model.limits !== null &&
		model.committedOver === null &&
		saved !== null &&
		!sameLimits(model.limits, saved)
	)
}

/** The committed edits go once the saved value moved off its base or reached them. */
export const isLimitsSettled = (model: AiTabModel, queries: Pick<AiQueries, "triage">): boolean => {
	const saved = savedLimits(queries)
	return (
		model.committedOver !== null &&
		saved !== null &&
		!queries.triage.waiting &&
		(!sameLimits(saved, model.committedOver) ||
			(model.limits !== null && sameLimits(saved, model.limits)))
	)
}
