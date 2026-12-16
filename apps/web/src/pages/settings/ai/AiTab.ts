// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/** The AI tab: the model provider (Maple managed or the org's OpenRouter key) and auto-triage. */
import { Command, Subscription } from "effect/ui"
import { Html } from "effect/ui/html"
import { OPENROUTER_BYOK_ADDON_ID } from "@maple/domain/billing"
import {
	AiTriageSettingsUpdateRequest,
	AttachRequest,
	ModelProviderUpdateRequest,
	OpenRouterKeyUpdateRequest,
} from "@maple/domain/http"
import { focusRadio } from "@maple/views/kit/RadioGroup"
import { toLoadFailure } from "@maple/views/data/load-failure"
import { Array as Arr, Effect, type Layer, Option, Schema, Stream, String as Str } from "effect"
import { trackProduct } from "../../../data/analytics"
import { buildCheckoutSuccessUrl } from "../../../kit/billing/checkout-return"
import { limitsUpdate } from "./ai-triage-limits"
import type { CredentialMode, Provider } from "./model"
import {
	ModelFederation,
	type AnthropicFederation,
	type OpenAiFederation,
} from "@maple/domain/model-provider"
import { MapleInternalApiClient } from "../../../platform/api-clients"
import { RefreshCustomer, toast } from "../../../app-requests"
import {
	AiTriageTag,
	ModelProviderTag,
	OpenRouterKeyTag,
	ReadAiTriageSettings,
	ReadModelProvider,
	ReadOpenRouterKey,
} from "../../../queries/settings-ai"
import {
	AI_TAB_ENTRY,
	AiTabMessage as Msg,
	AiTabMessage,
	AiTabModel,
	AiTabProps,
	isKeyInUse,
	isLimitsSettled,
	limitsDraftOf,
	providerDraftOf,
	savedLimits,
	type ProviderField,
	type ProviderDraft,
	savedProviderOf,
	valueOf,
} from "./model"
import { aiTabView } from "./view"

const errorText = (error: unknown) => toLoadFailure(error).message

/** Retry: a read goes again. */
export class RetryAiReads extends Command.Service<RetryAiReads>()("ai/Retry", {
	args: { read: Schema.Literals(["key", "triage", "provider"]) },
	invalidates: ({ read }) => [read === "key" ? OpenRouterKeyTag : AiTriageTag],
}) {
	static readonly layer = this.toLayer(() => Effect.void)
}

export class SaveOpenRouterKey extends Command.Service<SaveOpenRouterKey>()("ai/SaveKey", {
	args: { apiKey: Schema.String },
	success: Msg,
	invalidates: () => [OpenRouterKeyTag],
}) {
	static readonly layer = this.toLayer(
		Effect.map(
			MapleInternalApiClient,
			(client) =>
				({ apiKey }) =>
					client.openRouterKey.set({ payload: new OpenRouterKeyUpdateRequest({ apiKey }) }).pipe(
						Effect.match({
							onSuccess: () => Msg.SavedKey(),
							onFailure: (error) => Msg.FailedSaveKey({ error: errorText(error) }),
						}),
					),
		),
	)
}

export class RemoveOpenRouterKey extends Command.Service<RemoveOpenRouterKey>()("ai/RemoveKey", {
	success: Msg,
	invalidates: () => [OpenRouterKeyTag],
}) {
	static readonly layer = this.toLayer(
		Effect.map(
			MapleInternalApiClient,
			(client) => () =>
				client.openRouterKey.remove().pipe(
					Effect.match({
						onSuccess: () => Msg.RemovedKey(),
						onFailure: (error) => Msg.FailedRemoveKey({ error: errorText(error) }),
					}),
				),
		),
	)
}

/** Stripe's checkout returns to this tab; with a card on file the attach charges at once. */
/** What one save of the provider choice takes; `custom` also carries the endpoint and its shape. */
export const ProviderSaveArgs = Schema.Struct({
	provider: Schema.Literals(["openai", "anthropic", "custom"]),
	protocol: Schema.Literals(["openai", "anthropic"]),
	credential: Schema.Literals(["api_key", "workload_identity"]),
	baseUrl: Schema.optional(Schema.String),
	model: Schema.optional(Schema.String),
	apiKey: Schema.optional(Schema.String),
	federation: Schema.optional(ModelFederation),
})

/** What the save sends, with only what was chosen on the card; apart from the command so the wire shape needs no runtime. */
export const providerRequestOf = (args: typeof ProviderSaveArgs.Type): ModelProviderUpdateRequest =>
	new ModelProviderUpdateRequest({
		provider: args.provider,
		protocol: args.protocol,
		credential: args.credential,
		...Option.match(Option.fromUndefinedOr(args.baseUrl), {
			onNone: () => undefined,
			onSome: (baseUrl) => ({ baseUrl }),
		}),
		...Option.match(Option.fromUndefinedOr(args.model), {
			onNone: () => undefined,
			onSome: (model) => ({ model }),
		}),
		...Option.match(Option.fromUndefinedOr(args.apiKey), {
			onNone: () => undefined,
			onSome: (apiKey) => ({ apiKey }),
		}),
		...Option.match(Option.fromUndefinedOr(args.federation), {
			onNone: () => undefined,
			onSome: (federation) => ({ federation }),
		}),
	})

export class SaveModelProvider extends Command.Service<SaveModelProvider>()("ai/SaveProvider", {
	args: ProviderSaveArgs,
	success: Msg,
	invalidates: () => [ModelProviderTag],
}) {
	static readonly layer = this.toLayer(
		Effect.map(
			MapleInternalApiClient,
			(client) => (args) =>
				client.modelProvider.set({ payload: providerRequestOf(args) }).pipe(
					Effect.match({
						onSuccess: () => Msg.SavedProvider(),
						onFailure: (error) => Msg.FailedSaveProvider({ error: errorText(error) }),
					}),
				),
		),
	)
}

/** Back to Maple's account: the row is cleared, not stored as `maple`. */
export class RemoveModelProvider extends Command.Service<RemoveModelProvider>()("ai/RemoveProvider", {
	success: Msg,
	invalidates: () => [ModelProviderTag],
}) {
	static readonly layer = this.toLayer(
		Effect.map(
			MapleInternalApiClient,
			(client) => () =>
				client.modelProvider.remove().pipe(
					Effect.match({
						onSuccess: () => Msg.RemovedProvider(),
						onFailure: (error) => Msg.FailedRemoveProvider({ error: errorText(error) }),
					}),
				),
		),
	)
}

export class AttachOpenRouterAddOn extends Command.Service<AttachOpenRouterAddOn>()("ai/AttachAddOn", {
	success: Msg,
}) {
	static readonly layer = this.toLayer(
		Effect.map(
			MapleInternalApiClient,
			(client) => () =>
				Effect.sync(() => buildCheckoutSuccessUrl(window.location.href)).pipe(
					Effect.flatMap((successUrl) =>
						client.billing.attach({
							payload: new AttachRequest({ planId: OPENROUTER_BYOK_ADDON_ID, successUrl }),
						}),
					),
					Effect.match({
						onSuccess: ({ paymentUrl }) =>
							Msg.AttachedAddOn({
								paymentUrl:
									paymentUrl === undefined || paymentUrl === null || paymentUrl === ""
										? null
										: paymentUrl,
							}),
						onFailure: (error) => Msg.FailedAttachAddOn({ error: errorText(error) }),
					}),
				),
		),
	)
}

/** The attach left nothing to pay now: the key's standing reads again. */
export class RefreshOpenRouterKey extends Command.Service<RefreshOpenRouterKey>()("ai/RefreshKey", {
	invalidates: () => [OpenRouterKeyTag],
}) {
	static readonly layer = this.toLayer(() => Effect.void)
}

export class OpenAddOnCheckout extends Command.Service<OpenAddOnCheckout>()("ai/OpenAddOnCheckout", {
	args: { url: Schema.String },
}) {
	static readonly layer = this.toLayer(({ url }) =>
		trackProduct("plan_checkout_started", { plan_id: OPENROUTER_BYOK_ADDON_ID }).pipe(
			Effect.andThen(
				Effect.sync(() => {
					window.location.href = url
				}),
			),
		),
	)
}

export class UpdateAiTriage extends Command.Service<UpdateAiTriage>()("ai/UpdateTriage", {
	args: {
		enabled: Schema.optional(Schema.Boolean),
		maxRunsPerDay: Schema.optional(Schema.Number),
		maxPassesPerDay: Schema.optional(Schema.Number),
		purpose: Schema.Literals(["toggle", "limits"]),
	},
	success: Msg,
	invalidates: () => [AiTriageTag],
}) {
	static readonly layer = this.toLayer(
		Effect.map(
			MapleInternalApiClient,
			(client) =>
				({ enabled, maxRunsPerDay, maxPassesPerDay, purpose }) =>
					client.aiTriage
						.updateSettings({
							payload: new AiTriageSettingsUpdateRequest({
								...Option.match(Option.fromUndefinedOr(enabled), {
									onNone: () => undefined,
									onSome: (enabled) => ({ enabled }),
								}),
								...Option.match(Option.fromUndefinedOr(maxRunsPerDay), {
									onNone: () => undefined,
									onSome: (maxRunsPerDay) => ({ maxRunsPerDay }),
								}),
								...Option.match(Option.fromUndefinedOr(maxPassesPerDay), {
									onNone: () => undefined,
									onSome: (maxPassesPerDay) => ({ maxPassesPerDay }),
								}),
							}),
						})
						.pipe(
							Effect.match({
								onSuccess: () =>
									purpose === "toggle"
										? Msg.ToggledTriageTo({ isEnabled: enabled ?? false })
										: Msg.SavedLimits(),
								onFailure: (error) =>
									purpose === "toggle"
										? Msg.FailedToggleTriage({ error: errorText(error) })
										: Msg.FailedSaveLimits({ error: errorText(error) }),
							}),
						),
		),
	)
}

export const AiTabDef = Html.component({
	name: "AiTab",
	props: AiTabProps,
	model: AiTabModel,
	message: AiTabMessage,
	queries: {
		key: { query: ReadOpenRouterKey, args: ({ props }) => ({ orgId: props.orgId }) },
		provider: { query: ReadModelProvider, args: ({ props }) => ({ orgId: props.orgId }) },
		triage: {
			query: ReadAiTriageSettings,
			args: ({ props }) => (props.isTriageAvailable ? { orgId: props.orgId } : undefined),
		},
	},
})

type Impl = Parameters<typeof AiTabDef.make>[0]
type Update = Extract<Impl["update"], { readonly ClickedSaveLimits: unknown }>
type Step = Parameters<Update["ClickedSaveLimits"]>[0]

/**
 * A saved row's card picked by a click starts from what the row stores, as it did before the click:
 * an empty draft would otherwise save blanks over the stored endpoint and model. A draft that was
 * edited on this card is left alone, so fields an administrator cleared on purpose stay cleared and a
 * saved draft is not reseeded from a row that has not caught up yet.
 */
const seededDraft = ($: Step, provider: Provider): ProviderDraft | null => {
	const saved = savedProviderOf(valueOf($.queries.provider))
	if (saved !== provider || $.model.draftEditedFor === provider) return null
	return providerDraftOf({ ...$.model, picked: null }, valueOf($.queries.provider))
}

/**
 * Managed while the key is in use asks before removing it; otherwise the pick opens its card. Outside
 * a save it starts from what the card stores and owns that draft from then on, so the card edited
 * before reloads its own row next time instead of skipping its reseed. A card picked while a save is in
 * flight keeps the draft as it is: the save reads what was submitted, and the draft's owner stays.
 */
const picked = ($: Step, provider: Provider): Partial<AiTabModel> =>
	provider === "managed" && isKeyInUse($.queries)
		? $.model.keyWrite !== "Idle"
			? {}
			: { isRemoveOpen: true }
		: seededPick($, provider)

const seededPick = ($: Step, provider: Provider): Partial<AiTabModel> => {
	const draft = $.model.providerWrite === "Idle" ? seededDraft($, provider) : null
	return draft === null
		? { picked: provider }
		: { picked: provider, providerDraft: draft, draftEditedFor: provider }
}

const settledPick = ($: Step): Partial<AiTabModel> => {
	const card = $.model.picked
	if (card === null || $.model.draftEditedFor === card) return {}
	return { providerDraft: seededDraft($, card) ?? { ...AI_TAB_ENTRY.providerDraft }, draftEditedFor: card }
}

const saveLimits = ($: Step) => {
	const triage = valueOf($.queries.triage)
	if (triage === null) return $.model
	const update = limitsUpdate(limitsDraftOf($.model, $.queries), triage)
	if (!update.ok || $.model.isSavingLimits) return $.model
	return $.evolve({ isSavingLimits: true }).run(
		UpdateAiTriage.make({
			purpose: "limits",
			...(update.maxRunsPerDay !== null && { maxRunsPerDay: update.maxRunsPerDay }),
			...(update.maxPassesPerDay !== null && { maxPassesPerDay: update.maxPassesPerDay }),
		}),
	)
}

/** A change on a card names it and makes its draft the one being edited; on a saved row's card that draft starts from what the row stores. */
const adoptCard = ($: Step): Partial<AiTabModel> => {
	const card = $.model.picked ?? savedProviderOf(valueOf($.queries.provider))
	return { picked: card, draftEditedFor: card }
}

/**
 * The federation IDs a federated card collected: the provider's record when complete, `undefined` when
 * none was typed, `null` when some were (nothing is saved until all of them are).
 */
const federationOf = (
	choice: "openai" | "anthropic" | "custom",
	draft: ProviderDraft,
): AnthropicFederation | OpenAiFederation | undefined | null => {
	if (choice === "custom") return undefined
	const typed = (field: ProviderField) => Str.trim(draft[field])
	const complete = (ids: ReadonlyArray<string>) =>
		Arr.every(ids, (id) => id === "") ? undefined : Arr.some(ids, (id) => id === "") ? null : ids
	if (choice === "anthropic") {
		const ids = complete([typed("federationRuleId"), typed("organizationId"), typed("serviceAccountId")])
		if (ids === undefined || ids === null) return ids
		const [federationRuleId = "", organizationId = "", serviceAccountId = ""] = ids
		const workspaceId = typed("workspaceId")
		return {
			federationRuleId,
			organizationId,
			serviceAccountId,
			...(workspaceId !== "" ? { workspaceId } : undefined),
		}
	}
	const ids = complete([typed("identityProviderId"), typed("serviceAccountId")])
	if (ids === undefined || ids === null) return ids
	const [identityProviderId = "", serviceAccountId = ""] = ids
	return { identityProviderId, serviceAccountId }
}

const update: Update = {
	ClickedRetryKey: ($) => $.run(RetryAiReads.make({ read: "key" })),
	PickedCredential: ($, { credential }) =>
		$.evolve({
			...adoptCard($),
			providerDraft: { ...providerDraftOf($.model, valueOf($.queries.provider)), credential },
		}),
	PickedProtocol: ($, { protocol }) =>
		$.evolve({
			...adoptCard($),
			providerDraft: { ...providerDraftOf($.model, valueOf($.queries.provider)), protocol },
		}),
	ChangedProviderField: ($, { field, value }) =>
		$.model.providerWrite === "Saving"
			? $.model
			: $.evolve({
					...adoptCard($),
					providerDraft: {
						...providerDraftOf($.model, valueOf($.queries.provider)),
						[field]: value,
					},
				}),
	SubmittedProvider: ($) => {
		// The card on screen is the one to save: a saved row's shows as picked before a click names it.
		const savedRow = valueOf($.queries.provider)
		const choice = $.model.picked ?? (isKeyInUse($.queries) ? null : savedProviderOf(savedRow))
		// OpenRouter's key has its own table; this form covers the other three.
		if (choice !== "openai" && choice !== "anthropic" && choice !== "custom") return $.model
		if ($.model.providerWrite !== "Idle") return $.model
		const draft = providerDraftOf($.model, savedRow)
		const baseUrl = Str.trim(draft.baseUrl)
		const modelId = Str.trim(draft.model)
		const apiKey = Str.trim(draft.apiKey)
		const credential: CredentialMode = draft.credential
		// A custom endpoint has no default to fall back on, and a key is what the mode promises.
		if (choice === "custom" && baseUrl === "") return $.model
		// A token reaches a model through the provider's federation (its IDs, all of them) or an endpoint
		// of the org's own that verifies this deployment's JWKS; a half-filled federation saves nothing.
		// Under an API key the card hides those fields, so what was typed there is not the card's.
		const federation = credential === "workload_identity" ? federationOf(choice, draft) : undefined
		if (federation === null) return $.model
		if (credential === "workload_identity" && federation === undefined && baseUrl === "") return $.model
		if (credential === "api_key" && apiKey === "") return $.model
		return $.evolve({ providerWrite: "Saving" }).run(
			SaveModelProvider.make({
				provider: choice,
				protocol: draft.protocol,
				credential,
				...(credential === "workload_identity" && federation !== undefined
					? { federation }
					: undefined),
				...(baseUrl === "" ? undefined : { baseUrl }),
				...(modelId === "" ? undefined : { model: modelId }),
				...(credential === "api_key" ? { apiKey } : undefined),
			}),
		)
	},
	SavedProvider: ($) =>
		$.evolve({
			providerWrite: "Idle",
			providerDraft: { ...$.model.providerDraft, apiKey: "" },
			...settledPick($),
		}).run(toast("success", "Model provider saved")),
	FailedSaveProvider: ($, { error }) =>
		$.evolve({ providerWrite: "Idle", ...settledPick($) }).run(
			toast("error", "Couldn't save the provider", error),
		),
	ClickedRemoveProvider: ($) =>
		$.model.providerWrite !== "Idle"
			? $.model
			: $.evolve({ providerWrite: "Removing" }).run(RemoveModelProvider.make({})),
	RemovedProvider: ($) =>
		$.evolve({ providerWrite: "Idle", picked: null, draftEditedFor: null }).run(
			toast("success", "Switched to Maple managed"),
		),
	FailedRemoveProvider: ($, { error }) =>
		$.evolve({ providerWrite: "Idle" }).run(toast("error", "Couldn't remove the provider", error)),
	ClickedRetryTriage: ($) => $.run(RetryAiReads.make({ read: "triage" })),
	PickedProvider: ($, { provider }) => $.evolve(picked($, provider)),
	MovedProvider: ($, { provider, id }) =>
		$.evolve(picked($, provider)).run(focusRadio(id, Msg.CompletedFocusProvider())),
	CompletedFocusProvider: ($) => $.model,
	ClickedReplace: ($) => $.evolve({ isReplacing: true }),
	ClickedCancelReplace: ($) =>
		$.evolve({ isReplacing: false, keyDraft: "", isKeyFocused: false, isKeyTouched: false }),
	ChangedKey: ($, { value }) => ($.model.keyWrite === "Saving" ? $.model : $.evolve({ keyDraft: value })),
	FocusedKey: ($) => $.evolve({ isKeyFocused: true }),
	BlurredKey: ($) => $.evolve({ isKeyFocused: false, isKeyTouched: true }),
	SubmittedKey: ($) => {
		const apiKey = Str.trim($.model.keyDraft)
		return apiKey === "" || $.model.keyWrite !== "Idle"
			? $.model
			: $.evolve({ keyWrite: "Saving" }).run(SaveOpenRouterKey.make({ apiKey }))
	},
	SavedKey: ($) =>
		$.evolve({
			keyWrite: "Idle",
			isReplacing: false,
			keyDraft: "",
			isKeyFocused: false,
			isKeyTouched: false,
		}).run(toast("success", "OpenRouter key saved")),
	FailedSaveKey: ($, { error }) =>
		$.evolve({ keyWrite: "Idle" }).run(toast("error", "Couldn't save the key", error)),
	ClickedRemoveKey: ($) => ($.model.keyWrite !== "Idle" ? $.model : $.evolve({ isRemoveOpen: true })),
	ClosedRemove: ($) => ($.model.keyWrite === "Removing" ? $.model : $.evolve({ isRemoveOpen: false })),
	ClickedConfirmRemove: ($) =>
		$.model.keyWrite !== "Idle"
			? $.model
			: $.evolve({ keyWrite: "Removing" }).run(RemoveOpenRouterKey.make({})),
	RemovedKey: ($) =>
		$.evolve({ keyWrite: "Idle", isRemoveOpen: false, picked: null }).run(
			toast("success", "Switched to Maple managed"),
		),
	FailedRemoveKey: ($, { error }) =>
		$.evolve({ keyWrite: "Idle", isRemoveOpen: false }).run(
			toast("error", "Couldn't remove the key", error),
		),
	ClickedAddOn: ($) => ($.model.isAttachingAddOn ? $.model : $.evolve({ isAddOnOpen: true })),
	ClosedAddOn: ($) => ($.model.isAttachingAddOn ? $.model : $.evolve({ isAddOnOpen: false })),
	ClickedConfirmAddOn: ($) =>
		$.model.isAttachingAddOn
			? $.model
			: $.evolve({ isAttachingAddOn: true }).run(AttachOpenRouterAddOn.make({})),
	// With a card on file the attach charges at once; otherwise checkout follows.
	AttachedAddOn: ($, { paymentUrl }) => {
		const closed = $.evolve({ isAttachingAddOn: false, isAddOnOpen: false })
		return paymentUrl !== null
			? closed.run(OpenAddOnCheckout.make({ url: paymentUrl }))
			: closed.run(
					RefreshOpenRouterKey.make({}),
					// The add-on is on the app's customer too: the root re-reads it.
					RefreshCustomer.make({
						toast: { type: "success", title: "Add-on added", description: "" },
					}),
				)
	},
	FailedAttachAddOn: ($, { error }) =>
		$.evolve({ isAttachingAddOn: false, isAddOnOpen: false }).run(
			toast("error", "Couldn't add the add-on", error),
		),
	ToggledTriage: ($) => {
		const triage = valueOf($.queries.triage)
		return triage === null || $.model.isToggling
			? $.model
			: $.evolve({ isToggling: true }).run(
					UpdateAiTriage.make({ purpose: "toggle", enabled: !triage.enabled }),
				)
	},
	ToggledTriageTo: ($, { isEnabled }) =>
		$.evolve({ isToggling: false }).run(
			toast("success", isEnabled ? "Auto-triage turned on" : "Auto-triage turned off"),
		),
	FailedToggleTriage: ($, { error }) =>
		$.evolve({ isToggling: false }).run(toast("error", "Couldn't update auto-triage settings", error)),
	// The save in flight sends what was typed; edits wait for it, as the disabled inputs do.
	ChangedLimit: ($, { field, value }) =>
		$.model.isSavingLimits
			? $.model
			: $.evolve({
					limits: { ...limitsDraftOf($.model, $.queries), [field]: value },
					committedOver: null,
				}),
	ToggledAdvanced: ($) => $.evolve({ isAdvancedOpen: !$.model.isAdvancedOpen }),
	ClickedDiscardLimits: ($) =>
		$.model.isSavingLimits ? $.model : $.evolve({ limits: null, committedOver: null }),
	ClickedSaveLimits: ($) => saveLimits($),
	SavedLimits: ($) =>
		$.evolve({ isSavingLimits: false, committedOver: savedLimits($.queries) }).run(
			toast("success", "Auto-triage limits saved"),
		),
	FailedSaveLimits: ($, { error }) =>
		$.evolve({ isSavingLimits: false }).run(
			toast("error", "Couldn't update auto-triage settings", error),
		),
	SettledLimits: ($) => $.evolve({ limits: null, committedOver: null }),
}

const subscriptions: Impl["subscriptions"] = ($) => {
	const saved = savedLimits($.queries)
	return [
		isLimitsSettled($.model, $.queries) &&
			saved !== null &&
			Subscription.make("limits-settled", `${saved.maxRunsPerDay}|${saved.maxPassesPerDay}`, () =>
				Stream.make(Msg.SettledLimits()),
			),
	]
}

const view: Impl["view"] = (h, model) => aiTabView(h, { model, props: h.props, queries: h.queries })

export const AiTab = AiTabDef.make({ init: () => AI_TAB_ENTRY, update, subscriptions, view })

/** The tab entered with `seed` over its entry Model, as if those messages had already arrived. */
export const seededAiTab = (seed: Partial<AiTabModel>) =>
	AiTabDef.make({ init: () => ({ ...AI_TAB_ENTRY, ...seed }), update, subscriptions, view })

/** The tab's reads and writes, for the page that mounts it to provide (with the app requests). */
export const aiTabLayers = [
	ReadOpenRouterKey.layer,
	ReadAiTriageSettings.layer,
	ReadModelProvider.layer,
	SaveModelProvider.layer,
	RemoveModelProvider.layer,
	RetryAiReads.layer,
	SaveOpenRouterKey.layer,
	RemoveOpenRouterKey.layer,
	AttachOpenRouterAddOn.layer,
	RefreshOpenRouterKey.layer,
	OpenAddOnCheckout.layer,
	UpdateAiTriage.layer,
] as const

/** Every read and write the tab mounts. A layer the list omits is not a missing feature but a dead
 * page: the tab subscribes on mount and the whole tab fails in subscription (0667b08e).
 */
type AiTabServices =
	| ReadOpenRouterKey
	| ReadAiTriageSettings
	| ReadModelProvider
	| RetryAiReads
	| SaveOpenRouterKey
	| RemoveOpenRouterKey
	| SaveModelProvider
	| RemoveModelProvider
	| AttachOpenRouterAddOn
	| RefreshOpenRouterKey
	| OpenAddOnCheckout
	| UpdateAiTriage

/** What the list actually serves, as a union. */
type AiTabLayerServices = Layer.Success<(typeof aiTabLayers)[number]>

/** True only when every read and write the tab mounts is served by the list; otherwise it does not
 * compile and names the service that would have left the page empty.
 */
export const aiTabLayersCoverTheTab: [Exclude<AiTabServices, AiTabLayerServices>] extends [never]
	? true
	: Exclude<AiTabServices, AiTabLayerServices> = true
