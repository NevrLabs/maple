// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/** The AI tab: the model provider, auto-triage and its daily ceilings, and where escalation lives. */
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { AiTriageSettingsDocument, OpenRouterKeyDocument } from "@maple/domain/http"
import * as Policy from "@maple/domain/policy"
import { formatNumber } from "@maple/ui/lib/format"
import { cn } from "@maple/ui/lib/utils"
import { Button, LinkButton } from "@maple/views/kit/Button"
import { CollapsibleView } from "@maple/views/kit/Collapsible"
import { ConfirmDialog } from "@maple/views/kit/ConfirmDialog"
import { Badge } from "@maple/views/kit/Display"
import { ErrorState } from "@maple/views/kit/ErrorState"
import {
	Field,
	FieldDescription,
	FieldError,
	type FieldIds,
	FieldInput,
	FieldLabel,
	type FieldState,
} from "@maple/views/kit/Field"
import { Icon } from "@maple/views/kit/Icon"
import { Input } from "@maple/views/kit/Input"
import { Label } from "@maple/views/kit/Label"
import { Meter } from "@maple/views/kit/Meter"
import { Panel } from "@maple/views/kit/Panel"
import { Radio, RadioGroup, type RadioGroupConfig, labelId } from "@maple/views/kit/RadioGroup"
import { SettingRow } from "@maple/views/kit/SettingRow"
import { Skeleton } from "@maple/views/kit/Skeleton"
import { HStack, VStack } from "@maple/views/kit/Stack"
import { SwitchControl } from "@maple/views/kit/Switch"
import { Typography } from "@maple/views/kit/Typography"
import { gridClass } from "@maple/views/kit/grid.helpers"
import { vstackClass } from "@maple/views/kit/stack.helpers"
import { typographyClass } from "@maple/views/kit/typography.helpers"
import { Option, String as Str, Array as Arr } from "effect"
import { type AiTabModel, FEDERATION_FIELDS, type ProviderField, providerDraftOf } from "./model"
import { denialReason } from "../../../kit/session-grants"
import { limitsUpdate, PASSES_PER_DAY_LIMITS, parseDailyLimit, RUNS_PER_DAY_LIMITS } from "./ai-triage-limits"
import { GatedControl } from "../../../kit/GatedControl"
import { SaveBar } from "../../../kit/SaveBar"
import { AdminOnlyNote, SettingsSection, SettingsSections } from "../../../kit/SettingsSection"
import {
	type AiCtx,
	AiTabMessage as Msg,
	failureOf,
	isLimitsDirty,
	limitsDraftOf,
	type Provider,
	valueOf,
} from "./model"

type H = Html.H<Msg>
type Content = View.Content<Msg>

const ADD_ON_PRICE = "$15/month"
const IDLE: FieldState = {
	isInvalid: false,
	isDirty: false,
	isFilled: false,
	isFocused: false,
	isTouched: false,
}
const TRIAGE_DESCRIPTION =
	"When an error or anomaly incident opens, an agent investigates it with read-only tools and attaches a triage summary. Runs on the model provider above."

const fieldIds = (name: string): FieldIds => ({
	control: name,
	label: `${name}-label`,
	error: `${name}-error`,
	description: `${name}-description`,
})

const RADIO_ITEMS = [
	{ value: "managed", id: "ai-provider-managed", inputId: "ai-provider-managed-input" },
	{ value: "openrouter", id: "ai-provider-openrouter", inputId: "ai-provider-openrouter-input" },
	{ value: "openai", id: "ai-provider-openai", inputId: "ai-provider-openai-input" },
	{ value: "anthropic", id: "ai-provider-anthropic", inputId: "ai-provider-anthropic-input" },
	{ value: "custom", id: "ai-provider-custom", inputId: "ai-provider-custom-input" },
] as const

/** A card's radio only exists for a listed item, so an unlisted provider is one you cannot pick. */
const asProvider = (value: string): Provider =>
	RADIO_ITEMS.find((item) => item.value === value)?.value ?? "managed"

const radioConfig = (selected: Provider): RadioGroupConfig<Msg> => ({
	value: Option.some(selected),
	items: RADIO_ITEMS,
	onSelect: (value) => Msg.PickedProvider({ provider: asProvider(value) }),
	onMove: (item) => Msg.MovedProvider({ provider: asProvider(item.value), id: item.id }),
})

const ProviderCard = (
	h: H,
	options: Readonly<{
		value: Provider
		selected: Provider
		title: string
		badge?: Content | undefined
		description: string
		children?: ReadonlyArray<Content> | undefined
	}>,
) => {
	const isSelected = options.value === options.selected
	return h.div
		.class(
			cn(
				"flex flex-col gap-3 rounded-md border bg-card p-4",
				isSelected && "border-primary-a4 bg-primary-a1",
			),
		)
		.children(
			Label(h, { className: "flex cursor-pointer flex-col items-stretch gap-2 font-normal" })
				.id(labelId(`ai-provider-${options.value}-input`))
				.children(
					HStack(h, { gap: "2.5", as: "span" }).children(
						...Radio(h, radioConfig(options.selected), options.value),
						Typography(h, { size: "sm", tone: "foreground", weight: "medium" }).children(
							options.title,
						),
						options.badge,
					),
					h.span
						.class("pl-6.5 text-xs leading-relaxed text-muted-foreground")
						.children(options.description),
				),
			isSelected &&
				options.children !== undefined &&
				h.div.class("pl-6.5").children(...options.children),
		)
}

const KeyForm = (h: H, ctx: AiCtx, isReplacing: boolean) => {
	const { model } = ctx
	const state: FieldState = {
		isInvalid: false,
		isDirty: model.keyDraft !== "",
		isFilled: model.keyDraft !== "",
		isFocused: model.isKeyFocused,
		isTouched: model.isKeyTouched,
	}
	const ids = fieldIds("openrouter-api-key")
	return h.form
		.class(vstackClass({ gap: "3" }))
		.on("submit", Msg.SubmittedKey(), { preventDefault: true })
		.children(
			Field(h, { state }).children(
				FieldLabel(h, { ids, state }).children(
					isReplacing ? "New OpenRouter API key" : "OpenRouter API key",
				),
				FieldInput(h, { ids, state })
					.attrs({ type: "password", autocomplete: "off", placeholder: "sk-or-v1-..." })
					.disabled(model.keyWrite === "Saving")
					.value(model.keyDraft)
					.on("input", ({ value }) => Msg.ChangedKey({ value }))
					.on("focus", Msg.FocusedKey())
					.on("blur", Msg.BlurredKey()),
				FieldDescription(h, { ids, state }).children(
					"Create one at openrouter.ai/settings/keys. Maple checks it with OpenRouter, then stores it encrypted.",
				),
			),
			HStack(h, { gap: "1.5" }).children(
				Button(
					h,
					{
						type: "submit",
						size: "sm",
						isLoading: model.keyWrite === "Saving",
						isDisabled: Str.trim(model.keyDraft) === "",
					},
					["Save key"],
				),
				isReplacing &&
					Button(h, { variant: "ghost", size: "sm", isDisabled: model.keyWrite === "Saving" }, [
						"Cancel",
					]).on("click", Msg.ClickedCancelReplace()),
			),
		)
}

const KeyHint = (h: H, current: OpenRouterKeyDocument, actions: ReadonlyArray<Content>, text?: Content) =>
	HStack(h, {
		gap: "2",
		align: "center",
		justify: "between",
		className: "rounded-md border bg-background py-1.5 pr-1.5 pl-2.5",
	}).children(
		text ??
			h.code
				.class(typographyClass({ size: "sm", mono: true, truncate: true }))
				.children("sk-or-...", current.keyHint ?? ""),
		...actions,
	)

/** A lapsed key's notice, the add-on's price and "Add to plan" (a plan change: `billing:manage`) behind a confirm. */
const AddOnUpsell = (h: H, ctx: AiCtx, current: OpenRouterKeyDocument) => {
	const { model } = ctx
	return VStack(h, { gap: "3" }).children(
		current.configured &&
			KeyHint(
				h,
				current,
				[
					Button(
						h,
						{
							variant: "destructive-ghost",
							size: "sm",
							className: "shrink-0",
							isDisabled: model.keyWrite !== "Idle",
						},
						["Remove"],
					).on("click", Msg.ClickedRemoveKey()),
				],
				Typography(h, { size: "xs", tone: "muted", as: "p", className: "leading-relaxed" }).children(
					"Your saved key (sk-or-...",
					current.keyHint ?? "",
					") is not in use because the add-on has lapsed.",
				),
			),
		Typography(h, { size: "xs", tone: "muted", as: "p", className: "leading-relaxed" }).children(
			"Needs the OpenRouter add-on, ",
			ADD_ON_PRICE,
			", billed with your plan. Cancel any time from billing.",
		),
		GatedControl(h, ctx.props, "billing:manage", (isLocked) => {
			const button = Button(
				h,
				{ size: "sm", className: "w-fit", isDisabled: model.isAttachingAddOn || isLocked },
				["Add to plan"],
			)
			return isLocked ? button : button.on("click", Msg.ClickedAddOn())
		}),
		ConfirmDialog(h, {
			id: "openrouter-add-on",
			open: model.isAddOnOpen,
			onClose: Msg.ClosedAddOn(),
			tone: "default",
			title: `Add the OpenRouter add-on for ${ADD_ON_PRICE}?`,
			description:
				"If your organization has a payment method on file, the add-on is attached right away and billed with your plan. Otherwise you continue to checkout.",
			confirmLabel: "Add to plan",
			onConfirm: Msg.ClickedConfirmAddOn(),
			isPending: model.isAttachingAddOn,
		}),
	)
}

const KeyPanel = (h: H, ctx: AiCtx, current: OpenRouterKeyDocument): ReadonlyArray<Content> => {
	const { model } = ctx
	if (!current.entitled) return [AddOnUpsell(h, ctx, current)]
	if (current.configured && !model.isReplacing)
		return [
			KeyHint(h, current, [
				HStack(h, { gap: "1", className: "shrink-0" }).children(
					Button(h, { variant: "outline", size: "sm", isDisabled: model.keyWrite === "Removing" }, [
						"Replace",
					]).on("click", Msg.ClickedReplace()),
					Button(
						h,
						{ variant: "destructive-ghost", size: "sm", isDisabled: model.keyWrite !== "Idle" },
						["Remove"],
					).on("click", Msg.ClickedRemoveKey()),
				),
			]),
		]
	return [KeyForm(h, ctx, current.configured)]
}

/** A text input of the own-endpoint form, with the kit's field state as KeyForm builds it. */
const DraftField = (
	h: H,
	options: Readonly<{
		model: AiTabModel
		field: ProviderField
		label: string
		placeholder: string
		/** Absent for a field that needs no explanation. */
		description?: string
		type?: "text" | "password"
		/** The browser's own check: a submit that lacks the value stops with its message. */
		isRequired?: boolean
	}>,
) => {
	const value = options.model.providerDraft[options.field]
	const state: FieldState = {
		isInvalid: false,
		isDirty: value !== "",
		isFilled: value !== "",
		isFocused: false,
		isTouched: value !== "",
	}
	const ids = fieldIds(`model-provider-${options.field}`)
	return Field(h, { state }).children(
		FieldLabel(h, { ids, state }).children(options.label),
		FieldInput(h, { ids, state })
			.attrs({
				type: options.type ?? "text",
				autocomplete: "off",
				placeholder: options.placeholder,
				...(options.isRequired === true ? { required: "required" } : undefined),
			})
			.disabled(options.model.providerWrite === "Saving")
			.value(value)
			.on("input", ({ value }) => Msg.ChangedProviderField({ field: options.field, value })),
		options.description !== undefined &&
			FieldDescription(h, { ids, state }).children(options.description),
	)
}

/**
 * The whole federation contract, in the card: what the endpoint has to trust and what it must check.
 * The issuer comes from the deployment (it hands it out before anything is saved); null means this
 * deployment cannot sign at all.
 */
const WorkloadIdentityGuide = (
	h: H,
	options: Readonly<{
		orgId: string
		provider: string
		issuer: string | null
		audience: string | null
	}>,
) =>
	options.issuer === null
		? Typography(h, {
				size: "xs",
				tone: "muted",
				as: "p",
				className: "leading-relaxed",
			}).children(
				"This deployment has no OIDC signing key, so it cannot mint tokens. Use an API key instead.",
			)
		: h.div.class("flex flex-col gap-1.5 rounded-sm border border-border bg-muted/40 p-3").children(
				Typography(h, { size: "xs", weight: "medium" }).children(
					"What the provider, or your endpoint, must trust",
				),
				...(
					[
						["Issuer", options.issuer],
						["Discovery", `${options.issuer}/.well-known/openid-configuration`],
						["JWKS", `${options.issuer}/jwks.json`],
						["Audience", options.audience ?? "maple-models"],
						["Subject", `org:${options.orgId}:${options.provider}:model`],
					] as ReadonlyArray<readonly [string, string]>
				).map(([label, value]) =>
					HStack(h, { gap: "2", as: "span" }).children(
						Typography(h, { size: "xs", tone: "muted", className: "w-16 shrink-0" }).children(
							label,
						),
						Typography(h, { size: "xs", mono: true, className: "break-all" }).children(value),
					),
				),
				Typography(h, {
					size: "xs",
					tone: "muted",
					as: "p",
					className: "leading-relaxed",
				}).children(
					"OpenAI and Anthropic exchange the token for their own short-lived credential with the IDs below: register this issuer and audience in their console and map the subject to a service account. A custom endpoint verifies RS256 against the JWKS itself, then checks iss, aud and exp. A token is minted per run, lasts 15 minutes and arrives as `Authorization: Bearer` on either shape; nothing is stored.",
				),
			)

/** The form the three own-endpoint cards share, with `custom` also choosing a wire shape. */
const EndpointForm = (h: H, ctx: AiCtx, picked: "openai" | "anthropic" | "custom") => {
	const { model } = ctx
	// A saved row's card shows what is stored until a click names it; the fields and buttons read
	// that draft, so what is on screen is what a save would send.
	const draft = providerDraftOf(model, valueOf(ctx.queries.provider))
	const formModel = { ...model, providerDraft: draft }
	const isCustom = picked === "custom"
	const isFederated = draft.credential === "workload_identity"
	// An endpoint already typed stays on screen under an API key too: the save would still send the
	// key there, so it must stay where it can be seen and cleared, never ride along unseen.
	const hasEndpoint = Str.trim(draft.baseUrl) !== ""
	// The browser asks for the IDs only when there is no endpoint to send the token to instead, or
	// once one was typed: a half-filled federation must not be dropped without a word.
	const anyFederationTyped = Arr.some(FEDERATION_FIELDS, (field) => Str.trim(draft[field]) !== "")
	return h.form
		.class(vstackClass({ gap: "3" }))
		.on("submit", Msg.SubmittedProvider(), { preventDefault: true })
		.children(
			(isCustom || isFederated || hasEndpoint) &&
				DraftField(h, {
					model: formModel,
					field: "baseUrl",
					label: "Endpoint URL",
					placeholder: "https://api.example.com/v1",
					isRequired: isFederated && isCustom,
					// With workload identity a provider either federates the token (its IDs below) or the
					// token goes to an endpoint of the org's own that verifies this deployment's JWKS; a
					// custom endpoint is always the latter. Plain HTTP is allowed for a gateway inside a
					// trusted network, never hidden: a token or key sent that way can be captured and replayed.
					description: isCustom
						? "Any gateway speaking this shape. It must be http(s)."
						: isFederated
							? "Instead of the provider's federation: your own gateway, the one verifying this deployment's JWKS. Leave it empty to use the provider. Use HTTPS outside a trusted network."
							: "Leave empty for the provider's own API; a gateway here receives the key.",
				}),
			isFederated &&
				!isCustom &&
				Arr.map(
					picked === "anthropic"
						? ([
								["federationRuleId", "Federation rule ID", "fdrl_..."],
								["organizationId", "Organization ID", "the org's UUID in its console"],
								["serviceAccountId", "Service account ID", "svac_..."],
								[
									"workspaceId",
									"Workspace ID",
									"wrkspc_..., unless the rule covers exactly one workspace",
								],
							] as const)
						: ([
								[
									"identityProviderId",
									"Identity provider ID",
									"the Workload Identity Provider's ID",
								],
								["serviceAccountId", "Service account ID", "the mapped service account's ID"],
							] as const),
					([field, label, placeholder], index) =>
						DraftField(h, {
							model: formModel,
							field,
							label,
							placeholder,
							isRequired: (!hasEndpoint || anyFederationTyped) && index < 3,
							...(index === 0
								? {
										description:
											picked === "anthropic"
												? "From the provider's console (Workload identity): its token exchange maps this deployment's token onto the service account. Leave all empty to use your own endpoint instead."
												: "From the platform console (Organization Settings, Security, Workload Identity Provider): the provider whose service account mapping this deployment's token resolves to. Leave both empty to use your own endpoint instead.",
									}
								: undefined),
						}),
				),
			DraftField(h, {
				model: formModel,
				field: "model",
				label: "Model id",
				placeholder: isCustom ? "their-model-name" : "the provider's default",
				description: "Leave empty to use the provider's default model.",
			}),
			isCustom &&
				HStack(h, { gap: "1.5" }).children(
					Button(
						h,
						{
							variant: draft.protocol === "openai" ? "secondary" : "ghost",
							size: "sm",
							type: "button",
						},
						["OpenAI shape"],
					).on("click", Msg.PickedProtocol({ protocol: "openai" })),
					Button(
						h,
						{
							variant: draft.protocol === "anthropic" ? "secondary" : "ghost",
							size: "sm",
							type: "button",
						},
						["Anthropic shape"],
					).on("click", Msg.PickedProtocol({ protocol: "anthropic" })),
				),
			HStack(h, { gap: "1.5" }).children(
				Button(
					h,
					{
						variant: draft.credential === "api_key" ? "secondary" : "ghost",
						size: "sm",
						type: "button",
					},
					["API key"],
				).on("click", Msg.PickedCredential({ credential: "api_key" })),
				Button(h, { variant: isFederated ? "secondary" : "ghost", size: "sm", type: "button" }, [
					"Workload identity",
				]).on("click", Msg.PickedCredential({ credential: "workload_identity" })),
			),
			isFederated
				? WorkloadIdentityGuide(h, {
						orgId: ctx.props.orgId,
						provider: picked,
						issuer: valueOf(ctx.queries.provider)?.oidcIssuer ?? null,
						audience: valueOf(ctx.queries.provider)?.oidcAudience ?? null,
					})
				: DraftField(h, {
						model: formModel,
						field: "apiKey",
						label: "API key",
						placeholder: "sk-...",
						description: "Sealed before it is stored.",
						type: "password",
					}),
			HStack(h, { gap: "1.5" }).children(
				Button(
					h,
					{
						type: "submit",
						size: "sm",
						isLoading: model.providerWrite === "Saving",
						isDisabled: model.providerWrite !== "Idle",
					},
					["Save provider"],
				),
				Button(
					h,
					{ variant: "destructive-ghost", size: "sm", isDisabled: model.providerWrite !== "Idle" },
					["Use Maple managed"],
				).on("click", Msg.ClickedRemoveProvider()),
			),
		)
}

const ProviderChoice = (h: H, ctx: AiCtx, current: OpenRouterKeyDocument): ReadonlyArray<Content> => {
	const isInUse = current.entitled && current.configured
	const savedRow = valueOf(ctx.queries.provider)
	const saved: Provider = savedRow === null || savedRow.provider === "maple" ? "managed" : savedRow.provider
	const selected: Provider = ctx.model.picked ?? (isInUse ? "openrouter" : saved)
	return [
		RadioGroup(h, { label: "Model provider", className: gridClass({ sm: 2, gap: "3" }) }).children(
			ProviderCard(h, {
				value: "managed",
				selected,
				title: "Maple managed",
				description: "No setup. AI usage is billed on your plan.",
			}),
			ProviderCard(h, {
				value: "openrouter",
				selected,
				title: "Your OpenRouter key",
				badge: isInUse ? Badge(h, { variant: "ok" }).children("In use") : undefined,
				description: "OpenRouter bills the tokens. Maple stops charging for AI usage.",
				children: KeyPanel(h, ctx, current),
			}),
			ProviderCard(h, {
				value: "openai",
				selected,
				title: "Your OpenAI key",
				badge: saved === "openai" ? Badge(h, { variant: "ok" }).children("In use") : undefined,
				description: "An OpenAI endpoint on your account. OpenAI bills the tokens.",
				children: [EndpointForm(h, ctx, "openai")],
			}),
			ProviderCard(h, {
				value: "anthropic",
				selected,
				title: "Your Anthropic key",
				badge: saved === "anthropic" ? Badge(h, { variant: "ok" }).children("In use") : undefined,
				description: "Claude on your account, with prompt caching. Anthropic bills the tokens.",
				children: [EndpointForm(h, ctx, "anthropic")],
			}),
			ProviderCard(h, {
				value: "custom",
				selected,
				title: "Other OpenAI- or Anthropic-shaped endpoint",
				badge: saved === "custom" ? Badge(h, { variant: "ok" }).children("In use") : undefined,
				description: "Any gateway or provider speaking either shape, at any URL.",
				children: [EndpointForm(h, ctx, "custom")],
			}),
		),
		ConfirmDialog(h, {
			id: "openrouter-remove",
			open: ctx.model.isRemoveOpen,
			onClose: Msg.ClosedRemove(),
			title: "Remove your OpenRouter key?",
			description: "Maple managed models take over, and AI usage is billed on your plan again.",
			confirmLabel: "Remove key",
			onConfirm: Msg.ClickedConfirmRemove(),
			isPending: ctx.model.keyWrite === "Removing",
		}),
	]
}

/** The key is `llm_keys:manage`'s: a viewer here for auto-triage alone sees why, not the key's controls. */
const ProviderSection = (h: H, ctx: AiCtx) => {
	const failure = failureOf(ctx.queries.key)
	const key = valueOf(ctx.queries.key)
	return SettingsSection(
		h,
		{
			id: "ai-provider-heading",
			title: "Model provider",
			description: ["Runs investigations and pull request reviews. Models stay the same either way."],
			framed: false,
		},
		Policy.can(ctx.props.grants, "llm_keys:manage")
			? failure !== null
				? [
						ErrorState(h, {
							failure,
							title: "Couldn't load the model provider",
							variant: "row",
							onRetry: Msg.ClickedRetryKey(),
						}),
					]
				: key === null
					? [Skeleton(h, { className: "h-28 w-full" })]
					: ProviderChoice(h, ctx, key)
			: [AdminOnlyNote(h, [denialReason("llm_keys:manage")])],
	)
}

const LimitRow = (
	h: H,
	options: Readonly<{
		id: string
		label: string
		help: string
		value: string
		error: string | null
		limit: number
		spent: number
		isDisabled: boolean
		onInput: (value: string) => Msg
	}>,
) => {
	const state: FieldState = { ...IDLE, isInvalid: options.error !== null, isFilled: options.value !== "" }
	const ids = fieldIds(options.id)
	return Field(h, { className: "flex-row items-start justify-between gap-6 p-4", state }).children(
		VStack(h, { gap: "0.5", shrink: true }).children(
			FieldLabel(h, { ids, state }).children(options.label),
			FieldDescription(h, { ids, state, className: "max-w-sm leading-relaxed" }).children(options.help),
		),
		VStack(h, { gap: "2", className: "w-48 shrink-0" }).children(
			FieldInput(h, { ids, state })
				// An invalid field already says so; a valid one says it is not.
				.attrs(
					options.error === null
						? { inputmode: "numeric", "aria-invalid": "false" }
						: { inputmode: "numeric" },
				)
				.value(options.value)
				.disabled(options.isDisabled)
				.on("input", ({ value }) => options.onInput(value)),
			...(options.error === null
				? [
						Meter(h, {
							value: options.spent,
							max: options.limit,
							label: `${options.label} used today`,
						}),
						Typography(h, { size: "2xs", tone: "muted", mono: true }).children(
							formatNumber(options.spent),
							" used today",
						),
					]
				: [FieldError(h, { ids, state }).children(options.error)]),
		),
	)
}

const SwitchRow = (
	h: H,
	options: Readonly<{
		id: string
		label: string
		description: string
		isChecked: boolean
		isDisabled?: boolean
		onToggle?: Msg
		className: string
	}>,
) =>
	SettingRow(h, {
		ids: {
			control: `${options.id}-input`,
			label: `${options.id}-label`,
			description: `${options.id}-description`,
		},
		label: options.label,
		description: options.description,
		className: options.className,
		filled: options.isChecked,
		disabled: options.isDisabled,
		control: SwitchControl(h, {
			id: options.id,
			inputId: `${options.id}-input`,
			isChecked: options.isChecked,
			isDisabled: options.isDisabled,
			labelledBy: `${options.id}-label`,
			describedBy: `${options.id}-description`,
			isFilled: options.isChecked,
			onToggle: options.onToggle,
		}),
	})

/** `canConfigure`: the viewer holds `ai_triage:configure`, which saving these settings needs. */
const TriageForm = (h: H, ctx: AiCtx, current: AiTriageSettingsDocument, canConfigure: boolean) => {
	const { model } = ctx
	const draft = limitsDraftOf(model, ctx.queries)
	const runs = parseDailyLimit(draft.maxRunsPerDay, RUNS_PER_DAY_LIMITS)
	const passes = parseDailyLimit(draft.maxPassesPerDay, PASSES_PER_DAY_LIMITS)
	// An invalid ceiling keeps the section open.
	const isAdvancedOpen = model.isAdvancedOpen || !passes.ok
	return [
		...(canConfigure ? [] : [AdminOnlyNote(h, [denialReason("ai_triage:configure")])]),
		Panel(h, { className: "divide-y" }).children(
			SwitchRow(h, {
				id: "ai-triage-enabled",
				label: "Investigate new incidents",
				description: "Applies right away.",
				isChecked: current.enabled,
				isDisabled: model.isToggling || !canConfigure,
				onToggle: Msg.ToggledTriage(),
				className: "p-4",
			}),
			LimitRow(h, {
				id: "ai-triage-max-runs",
				label: "Investigations per day",
				help: "Per UTC day. Investigations you start or retry yourself are never blocked.",
				value: draft.maxRunsPerDay,
				error: runs.ok ? null : runs.message,
				limit: current.maxRunsPerDay,
				spent: current.usage.runs,
				isDisabled: model.isSavingLimits || !canConfigure,
				onInput: (value) => Msg.ChangedLimit({ field: "maxRunsPerDay", value }),
			}),
			CollapsibleView(
				h,
				{
					isOpen: isAdvancedOpen,
					onToggle: Msg.ToggledAdvanced(),
					panelId: "ai-triage-advanced",
					triggerClassName: "group flex w-full items-center gap-2 px-4 py-3 text-left",
					trigger: [
						Icon(h, "ChevronRightIcon", {
							size: 14,
							className:
								"shrink-0 text-muted-foreground transition-transform group-data-panel-open:rotate-90",
						}),
						Typography(h, { size: "xs", tone: "foreground", weight: "medium" }).children(
							"Advanced limits",
						),
						Typography(h, { size: "2xs", tone: "muted", truncate: true }).children(
							"Model passes per day, reserve for high and critical incidents",
						),
					],
				},
				[
					h.div.children(
						LimitRow(h, {
							id: "ai-triage-max-passes",
							label: "Model passes per day",
							help: "The spend ceiling. An investigation is one model pass. Three tenths of it is reserved for high and critical incidents.",
							value: draft.maxPassesPerDay,
							error: passes.ok ? null : passes.message,
							limit: current.maxPassesPerDay,
							spent: current.usage.passes,
							isDisabled: model.isSavingLimits || !canConfigure,
							onInput: (value) => Msg.ChangedLimit({ field: "maxPassesPerDay", value }),
						}),
					),
				],
			),
		),
		...SaveBar(h, {
			isDirty: isLimitsDirty(model, ctx.queries),
			isPending: model.isSavingLimits,
			onDiscard: Msg.ClickedDiscardLimits(),
			onSave: Msg.ClickedSaveLimits(),
			isSaveDisabled: !limitsUpdate(draft, current).ok,
		}),
	]
}

const TriageTeaser = (h: H) =>
	SettingsSection(
		h,
		{
			id: "ai-triage-heading",
			title: "Auto-triage",
			description: [TRIAGE_DESCRIPTION],
			badge: Badge(h, { variant: "muted" }).children("Coming soon"),
			framed: false,
		},
		[
			Panel(h, { className: "divide-y" }).children(
				SwitchRow(h, {
					id: "ai-triage-teaser-enabled",
					label: "Investigate new incidents",
					description: "Not yet available for your organization.",
					isChecked: false,
					isDisabled: true,
					className: "p-4",
				}),
				SettingRow(h, {
					ids: {
						control: "ai-triage-teaser-runs",
						label: "ai-triage-teaser-runs-label",
						description: "ai-triage-teaser-runs-description",
					},
					label: "Investigations per day",
					description: "Per UTC day. Investigations you start or retry yourself are never blocked.",
					className: "p-4",
					disabled: true,
					control: [
						Input(h, { id: "ai-triage-teaser-runs", className: "w-48", isDisabled: true })
							.attrs({ readonly: "", "aria-label": "Investigations per day" })
							.value("250"),
					],
				}),
			),
		],
	)

const TriageSection = (h: H, ctx: AiCtx) => {
	if (!ctx.props.isTriageAvailable) return TriageTeaser(h)
	const failure = failureOf(ctx.queries.triage)
	const triage = valueOf(ctx.queries.triage)
	return SettingsSection(
		h,
		{ id: "ai-triage-heading", title: "Auto-triage", description: [TRIAGE_DESCRIPTION], framed: false },
		failure !== null
			? [
					ErrorState(h, {
						failure,
						title: "Couldn't load auto-triage settings",
						variant: "row",
						onRetry: Msg.ClickedRetryTriage(),
					}),
				]
			: triage === null
				? [Skeleton(h, { className: "h-40 w-full" })]
				: TriageForm(h, ctx, triage, Policy.can(ctx.props.grants, "ai_triage:configure")),
	)
}

const EscalationCard = (h: H) =>
	HStack(h, {
		gap: "4",
		align: "start",
		justify: "between",
		className: "rounded-md border border-dashed p-4",
	}).children(
		HStack(h, { gap: "3", align: "stretch", shrink: true }).children(
			Icon(h, "BellIcon", {
				size: 16,
				className: typographyClass({ tone: "muted", className: "mt-0.5 shrink-0" }),
			}),
			VStack(h, { gap: "0.5", shrink: true }).children(
				Typography(h, { size: "sm", tone: "foreground", weight: "medium" }).children(
					"Escalation routing",
				),
				h.span
					.class("font-prose text-xs leading-relaxed text-muted-foreground")
					.children("Route triaged issues by severity and confidence to your alert destinations."),
			),
		),
		LinkButton(
			h,
			{ variant: "outline", size: "sm", className: "shrink-0", href: "/settings/automation" },
			["Open automation"],
		),
	)

export const aiTabView = (h: H, ctx: AiCtx) =>
	SettingsSections(h, [ProviderSection(h, ctx), TriageSection(h, ctx), EscalationCard(h)])
