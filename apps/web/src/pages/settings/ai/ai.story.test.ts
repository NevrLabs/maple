// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import * as Policy from "@maple/domain/policy"
import { Effect, type Scope } from "effect"
import { describe, expect, it } from "vitest"
import { RefreshCustomer, ShowToast } from "../../../app-requests"
import {
	AiTab,
	AttachOpenRouterAddOn,
	OpenAddOnCheckout,
	RefreshOpenRouterKey,
	RemoveOpenRouterKey,
	SaveModelProvider,
	SaveOpenRouterKey,
	UpdateAiTriage,
} from "./AiTab"
import { keyDocument, providerDocument, triageDocument } from "./fixture-ai"
import { AiTabMessage as Msg, isLimitsDirty, providerDraftOf } from "./model"

const run = <E>(steps: Effect.Effect<void, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(steps))
const argsOf = (s: { readonly pending: ReadonlyArray<{ readonly command: { readonly args: unknown } }> }) =>
	s.pending[0]?.command.args

const ADMIN = Policy.grantsOf(["org:admin"])

const loaded = (entitled = true, configured = false) =>
	Effect.gen(function* () {
		const s = yield* Story.make(AiTab, { orgId: "org_parity", grants: ADMIN, isTriageAvailable: true })
		s.loaded("key", keyDocument(entitled, configured))
		s.loaded("triage", triageDocument())
		s.loaded("provider", providerDocument())
		return s
	})

describe("AI tab", () => {
	it("a changed ceiling is dirty, saves only that ceiling and stays shown until the refetch moves", () =>
		run(
			Effect.gen(function* () {
				const s = yield* loaded()
				s.send(Msg.ChangedLimit({ field: "maxRunsPerDay", value: "80" }))
				expect(isLimitsDirty(s.model, s.queries)).toBe(true)
				s.send(Msg.ClickedSaveLimits()).expectExact(UpdateAiTriage)
				expect(argsOf(s)).toEqual({ purpose: "limits", maxRunsPerDay: 80 })
				s.resolve(UpdateAiTriage, Msg.SavedLimits())
				s.resolve(ShowToast, Component.noop)
				// Saved but not yet read back: the edit stays and is no longer dirty.
				expect(isLimitsDirty(s.model, s.queries)).toBe(false)
				expect(s.model.limits?.maxRunsPerDay).toBe("80")
				// The refetch lands on the saved ceiling: the edits go.
				s.loaded("triage", triageDocument(true, 80))
				s.send(Msg.SettledLimits())
				expect(s.model.limits).toBeNull()
			}),
		))

	it("edits typed while the limits save wait, so the save's echo cannot drop them", () =>
		run(
			Effect.gen(function* () {
				const s = yield* loaded()
				s.send(Msg.ChangedLimit({ field: "maxRunsPerDay", value: "80" }))
				s.send(Msg.ClickedSaveLimits()).expectExact(UpdateAiTriage)
				s.keepPending(UpdateAiTriage)
				s.send(Msg.ChangedLimit({ field: "maxRunsPerDay", value: "90" }))
				expect(s.model.limits?.maxRunsPerDay).toBe("80")
				s.send(Msg.ClickedDiscardLimits())
				expect(s.model.limits?.maxRunsPerDay).toBe("80")
				s.resolve(UpdateAiTriage, Msg.SavedLimits())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("an invalid ceiling blocks the save", () =>
		run(
			Effect.gen(function* () {
				const s = yield* loaded()
				s.send(Msg.ChangedLimit({ field: "maxPassesPerDay", value: "abc" }))
				s.send(Msg.ClickedSaveLimits()).expectNone()
				expect(s.model.isSavingLimits).toBe(false)
			}),
		))

	it("a key save and a key remove never run together", () =>
		run(
			Effect.gen(function* () {
				const s = yield* loaded(true, false)
				s.send(Msg.PickedProvider({ provider: "openrouter" }))
				s.send(Msg.ChangedKey({ value: " sk-or-v1-abc " }))
				s.send(Msg.SubmittedKey()).expectExact(SaveOpenRouterKey)
				expect(argsOf(s)).toEqual({ apiKey: "sk-or-v1-abc" })
				s.keepPending(SaveOpenRouterKey)
				s.send(Msg.ClickedRemoveKey())
				expect(s.model.isRemoveOpen).toBe(false)
				s.send(Msg.ClickedConfirmRemove())
				expect(s.pending).toHaveLength(1)
				s.resolve(SaveOpenRouterKey, Msg.SavedKey())
				expect(argsOf(s)).toMatchObject({ type: "success", title: "OpenRouter key saved" })
				s.resolve(ShowToast, Component.noop)
				s.send(Msg.ClickedRemoveKey())
				s.send(Msg.ClickedConfirmRemove()).expectExact(RemoveOpenRouterKey)
				s.keepPending(RemoveOpenRouterKey)
				s.send(Msg.ChangedKey({ value: "sk-or-v1-def" }))
				s.send(Msg.SubmittedKey())
				expect(s.pending).toHaveLength(1)
				s.resolve(RemoveOpenRouterKey, Msg.RemovedKey())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("an org without the add-on can add it: confirm, attach, then checkout or a refetch", () =>
		run(
			Effect.gen(function* () {
				const s = yield* loaded(false, false)
				s.send(Msg.PickedProvider({ provider: "openrouter" }))
				s.send(Msg.ClickedAddOn())
				expect(s.model.isAddOnOpen).toBe(true)
				s.send(Msg.ClickedConfirmAddOn()).expectExact(AttachOpenRouterAddOn)
				s.keepPending(AttachOpenRouterAddOn)
				s.send(Msg.ClickedConfirmAddOn())
				expect(s.pending).toHaveLength(1)
				s.resolve(
					AttachOpenRouterAddOn,
					Msg.AttachedAddOn({ paymentUrl: "https://checkout.stripe.com/x" }),
				)
				expect(argsOf(s)).toEqual({ url: "https://checkout.stripe.com/x" })
				s.resolve(OpenAddOnCheckout, Component.noop)
				s.send(Msg.ClickedAddOn())
				s.send(Msg.ClickedConfirmAddOn()).expectExact(AttachOpenRouterAddOn)
				s.resolve(AttachOpenRouterAddOn, Msg.AttachedAddOn({ paymentUrl: null }))
				expect(s.model.isAddOnOpen).toBe(false)
				s.resolve(RefreshOpenRouterKey, Component.noop)
				expect(argsOf(s)).toMatchObject({ toast: { type: "success", title: "Add-on added" } })
				s.resolve(RefreshCustomer, Component.noop)
			}),
		))

	it("picking Maple managed while the key is in use asks before removing it", () =>
		run(
			Effect.gen(function* () {
				const s = yield* loaded(true, true)
				s.send(Msg.PickedProvider({ provider: "managed" }))
				expect(s.model).toMatchObject({ isRemoveOpen: true, picked: null })
				s.send(Msg.ClickedConfirmRemove()).expectExact(RemoveOpenRouterKey)
				s.resolve(RemoveOpenRouterKey, Msg.RemovedKey())
				expect(argsOf(s)).toMatchObject({ title: "Switched to Maple managed" })
				s.resolve(ShowToast, Component.noop)
				expect(s.model.isRemoveOpen).toBe(false)
			}),
		))

	it("saving an OpenAI endpoint submits its shape and steps aside from Maple credits", () =>
		run(
			Effect.gen(function* () {
				const s = yield* loaded()
				s.send(Msg.PickedProvider({ provider: "openai" }))
				s.send(Msg.ChangedProviderField({ field: "model", value: "gpt-5.6" }))
				s.send(Msg.ChangedProviderField({ field: "apiKey", value: "sk-live-1" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				// The shape is the fixed provider's, and the key rides with the save.
				expect(argsOf(s)).toEqual({
					provider: "openai",
					protocol: "openai",
					credential: "api_key",
					model: "gpt-5.6",
					apiKey: "sk-live-1",
				})
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
				expect(s.model.providerWrite).toBe("Idle")
				expect(s.model.providerDraft.apiKey).toBe("")
			}),
		))

	it("a custom endpoint without a URL does not submit at all", () =>
		run(
			Effect.gen(function* () {
				const s = yield* loaded()
				s.send(Msg.PickedProvider({ provider: "custom" }))
				s.send(Msg.ChangedProviderField({ field: "apiKey", value: "sk-1" }))
				s.send(Msg.SubmittedProvider())
				// Nothing was sent: a custom endpoint has no default to fall back on.
				expect(s.pending).toHaveLength(0)
			}),
		))

	it("workload identity on a named provider needs its endpoint, and keeps that provider in the request", () =>
		run(
			Effect.gen(function* () {
				const s = yield* loaded()
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				s.send(Msg.PickedCredential({ credential: "workload_identity" }))
				s.send(Msg.SubmittedProvider())
				// Nothing was sent: the token is only good against a gateway of the org's own, and the
				// provider's own API would refuse it on every pass (2026-12-14: `no_diagnosis` each time).
				expect(s.pending).toHaveLength(0)
				s.send(Msg.ChangedProviderField({ field: "baseUrl", value: "https://models.example.test" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				// The named provider stays: it is the token's subject, so the gateway can tell who calls.
				expect(argsOf(s)).toMatchObject({
					provider: "anthropic",
					credential: "workload_identity",
					baseUrl: "https://models.example.test",
				})
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("a saved row's card saves without a click naming it first", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				// The row found on Noovoleum (2026-12-14): workload identity with no endpoint.
				s.loaded("provider", providerDocument("anthropic", undefined, "workload_identity"))
				// Its card shows as picked through the fallback while `picked` is still null.
				expect(s.model.picked).toBeNull()
				s.send(Msg.PickedCredential({ credential: "workload_identity" }))
				s.send(Msg.ChangedProviderField({ field: "baseUrl", value: "https://models.example.test" }))
				// The repair saves: it must not vanish for want of a click on the card already on screen.
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				expect(argsOf(s)).toMatchObject({
					provider: "anthropic",
					credential: "workload_identity",
					baseUrl: "https://models.example.test",
				})
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("a saved row's card shows what is stored, and a change typed on it keeps the rest", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded(
					"provider",
					providerDocument("anthropic", undefined, "workload_identity", {
						baseUrl: "https://gw.example.test",
						model: "claude-x",
					}),
				)
				// Only the model is edited, on a card no click has named yet.
				s.send(Msg.ChangedProviderField({ field: "model", value: "claude-y" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				// The stored credential and endpoint ride along: the edit changed the model and nothing else.
				expect(argsOf(s)).toEqual({
					provider: "anthropic",
					protocol: "anthropic",
					credential: "workload_identity",
					baseUrl: "https://gw.example.test",
					model: "claude-y",
				})
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("returning to a saved row's card by click starts from what is stored", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded(
					"provider",
					providerDocument("anthropic", undefined, "api_key", {
						baseUrl: "https://gw.example.test",
						model: "claude-x",
					}),
				)
				// Away to Maple managed and back: the card is now named by a click, so the fallback no longer fills it.
				s.send(Msg.PickedProvider({ provider: "managed" }))
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				s.send(Msg.ChangedProviderField({ field: "apiKey", value: "sk-new" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				// The replacement key is the only change: the stored endpoint and model ride along.
				expect(argsOf(s)).toEqual({
					provider: "anthropic",
					protocol: "anthropic",
					credential: "api_key",
					baseUrl: "https://gw.example.test",
					model: "claude-x",
					apiKey: "sk-new",
				})
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("fields an administrator cleared on a saved card stay cleared across a switch away and back", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded(
					"provider",
					providerDocument("openai", undefined, "api_key", {
						baseUrl: "https://gw.example.test",
						model: "gpt-x",
					}),
				)
				s.send(Msg.PickedProvider({ provider: "openai" }))
				// Both cleared on purpose: the provider's own API and its default model from now on.
				s.send(Msg.ChangedProviderField({ field: "baseUrl", value: "" }))
				s.send(Msg.ChangedProviderField({ field: "model", value: "" }))
				s.send(Msg.PickedProvider({ provider: "managed" }))
				s.send(Msg.PickedProvider({ provider: "openai" }))
				s.send(Msg.ChangedProviderField({ field: "apiKey", value: "sk-new" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				// The cleared fields are not seeded back from the row: the edit was deliberate.
				expect(argsOf(s)).toEqual({
					provider: "openai",
					protocol: "openai",
					credential: "api_key",
					apiKey: "sk-new",
				})
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("an edit on another card does not stop the saved card from loading what its row stores", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded(
					"provider",
					providerDocument("anthropic", undefined, "workload_identity", {
						baseUrl: "https://gw.example.test",
						model: "claude-x",
					}),
				)
				// A key typed on the OpenAI card, never saved.
				s.send(Msg.PickedProvider({ provider: "openai" }))
				s.send(Msg.ChangedProviderField({ field: "apiKey", value: "sk-openai" }))
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				s.send(Msg.ChangedProviderField({ field: "model", value: "claude-y" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				// The saved Anthropic card started from its own row: the other card's key and shape stayed there.
				expect(argsOf(s)).toEqual({
					provider: "anthropic",
					protocol: "anthropic",
					credential: "workload_identity",
					baseUrl: "https://gw.example.test",
					model: "claude-y",
				})
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("a save is not reseeded from the row the refetch has not replaced yet", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded(
					"provider",
					providerDocument("anthropic", undefined, "workload_identity", {
						baseUrl: "https://gw.example.test",
						model: "claude-x",
					}),
				)
				s.send(Msg.ChangedProviderField({ field: "model", value: "claude-y" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
				// Away and back before the provider read has returned the saved row.
				s.send(Msg.PickedProvider({ provider: "managed" }))
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				// The draft still holds what was just saved, not the row's pre-save model.
				expect(argsOf(s)).toMatchObject({ provider: "anthropic", model: "claude-y" })
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("a card picked while another card's save is in flight does not replace the draft being saved", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded(
					"provider",
					providerDocument("anthropic", undefined, "workload_identity", {
						baseUrl: "https://gw.example.test",
						model: "claude-x",
					}),
				)
				// Switching the org from Anthropic to an OpenAI key; the save is in flight.
				s.send(Msg.PickedProvider({ provider: "openai" }))
				s.send(Msg.ChangedProviderField({ field: "apiKey", value: "sk-1" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				s.keepPending(SaveModelProvider)
				// The stored Anthropic row is still the row while the save runs: its card must not seed over the draft.
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				expect(s.model.providerDraft).toMatchObject({ apiKey: "sk-1", credential: "api_key" })
				expect(s.model.draftEditedFor).toBe("openai")
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
				// Once the save settles, the selected card starts from its own stored values.
				expect(s.model.draftEditedFor).toBe("anthropic")
				expect(s.model.providerDraft).toMatchObject({
					baseUrl: "https://gw.example.test",
					model: "claude-x",
					credential: "workload_identity",
				})
			}),
		))

	it("a card selected while another card's save fails starts from what it stores, not from the failed draft", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded(
					"provider",
					providerDocument("anthropic", undefined, "workload_identity", {
						baseUrl: "https://gw.example.test",
						model: "claude-x",
					}),
				)
				s.send(Msg.PickedProvider({ provider: "openai" }))
				s.send(Msg.ChangedProviderField({ field: "apiKey", value: "sk-1" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				s.keepPending(SaveModelProvider)
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				s.resolve(SaveModelProvider, Msg.FailedSaveProvider({ error: "boom" }))
				s.resolve(ShowToast, Component.noop)
				// The failed OpenAI key is not the Anthropic card's draft: a save here sends what Anthropic stores.
				expect(s.model.providerDraft).toMatchObject({
					baseUrl: "https://gw.example.test",
					model: "claude-x",
					apiKey: "",
					credential: "workload_identity",
				})
				expect(s.model.draftEditedFor).toBe("anthropic")
			}),
		))

	it("a card seeded by a pick owns its draft, so the card saved before reloads its own row after the refresh", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded(
					"provider",
					providerDocument("anthropic", undefined, "workload_identity", {
						baseUrl: "https://gw.example.test",
						model: "claude-x",
					}),
				)
				// Switching the org from Anthropic to an OpenAI key; the save lands before the provider read refreshes.
				s.send(Msg.PickedProvider({ provider: "openai" }))
				s.send(Msg.ChangedProviderField({ field: "apiKey", value: "sk-1" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
				// The stale row still says Anthropic: its card seeds from it and owns that draft.
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				expect(s.model.draftEditedFor).toBe("anthropic")
				// The refresh lands with the saved OpenAI row; its card must reload that row, not keep Anthropic's.
				s.loaded(
					"provider",
					providerDocument("openai", "sk-1", "api_key", { baseUrl: "", model: "gpt-x" }),
				)
				s.send(Msg.PickedProvider({ provider: "openai" }))
				expect(s.model.providerDraft).toMatchObject({ model: "gpt-x", credential: "api_key" })
				expect(s.model.draftEditedFor).toBe("openai")
			}),
		))

	it("a federated Anthropic card saves the provider's IDs with no endpoint", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded("provider", providerDocument("maple"))
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				s.send(Msg.PickedCredential({ credential: "workload_identity" }))
				s.send(Msg.ChangedProviderField({ field: "federationRuleId", value: "fdrl_1" }))
				s.send(Msg.ChangedProviderField({ field: "organizationId", value: "org-uuid" }))
				s.send(Msg.ChangedProviderField({ field: "serviceAccountId", value: "svac_1" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				// The provider's own API: no endpoint, the IDs the provider's exchange maps the token onto.
				expect(argsOf(s)).toMatchObject({
					provider: "anthropic",
					credential: "workload_identity",
					federation: {
						federationRuleId: "fdrl_1",
						organizationId: "org-uuid",
						serviceAccountId: "svac_1",
					},
				})
				expect(argsOf(s)).not.toHaveProperty("baseUrl")
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("a half-filled federation, or none with no endpoint, saves nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded("provider", providerDocument("maple"))
				s.send(Msg.PickedProvider({ provider: "openai" }))
				s.send(Msg.PickedCredential({ credential: "workload_identity" }))
				s.send(Msg.SubmittedProvider())
				expect(s.model.providerWrite).toBe("Idle")
				s.send(Msg.ChangedProviderField({ field: "identityProviderId", value: "wip_1" }))
				s.send(Msg.SubmittedProvider())
				expect(s.model.providerWrite).toBe("Idle")
			}),
		))

	it("an API-key save ignores a federation typed on the card before the switch", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded("provider", providerDocument("maple"))
				s.send(Msg.PickedProvider({ provider: "openai" }))
				s.send(Msg.PickedCredential({ credential: "workload_identity" }))
				s.send(Msg.ChangedProviderField({ field: "identityProviderId", value: "wip_1" }))
				s.send(Msg.PickedCredential({ credential: "api_key" }))
				s.send(Msg.ChangedProviderField({ field: "apiKey", value: "sk-1" }))
				s.send(Msg.SubmittedProvider()).expectExact(SaveModelProvider)
				expect(argsOf(s)).toMatchObject({ provider: "openai", credential: "api_key", apiKey: "sk-1" })
				expect(argsOf(s)).not.toHaveProperty("federation")
				s.resolve(SaveModelProvider, Msg.SavedProvider())
				s.resolve(ShowToast, Component.noop)
			}),
		))

	it("a federation typed on one provider's card never reaches another's; a saved one reopens", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(AiTab, {
					orgId: "org_parity",
					grants: ADMIN,
					isTriageAvailable: true,
				})
				s.loaded("key", keyDocument(false, false))
				s.loaded("triage", triageDocument())
				s.loaded("provider", providerDocument("maple"))
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				s.send(Msg.PickedCredential({ credential: "workload_identity" }))
				s.send(Msg.ChangedProviderField({ field: "federationRuleId", value: "fdrl_1" }))
				s.send(Msg.ChangedProviderField({ field: "serviceAccountId", value: "svac_anthropic" }))
				// The OpenAI card shares the service-account field by name: it starts without it.
				s.send(Msg.PickedProvider({ provider: "openai" }))
				expect(s.model.picked).toBe("openai")
				expect(providerDraftOf(s.model, null)).toMatchObject({
					serviceAccountId: "",
					federationRuleId: "",
				})
				s.send(Msg.ChangedProviderField({ field: "identityProviderId", value: "wip_1" }))
				s.send(Msg.SubmittedProvider())
				// Incomplete on its own: Anthropic's service account does not complete OpenAI's federation.
				expect(s.model.providerWrite).toBe("Idle")
				// Back on Anthropic the typed IDs are gone with the card that did not own them.
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				expect(providerDraftOf(s.model, null)).toMatchObject({
					federationRuleId: "",
					identityProviderId: "",
				})

				// A saved Anthropic federation reopens on its card, and only there.
				s.loaded(
					"provider",
					providerDocument("anthropic", undefined, "workload_identity", {
						federation: {
							federationRuleId: "fdrl_saved",
							organizationId: "o",
							serviceAccountId: "svac_saved",
						},
					}),
				)
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				expect(providerDraftOf(s.model, null)).toMatchObject({
					federationRuleId: "fdrl_saved",
					serviceAccountId: "svac_saved",
				})
				s.send(Msg.PickedProvider({ provider: "openai" }))
				expect(providerDraftOf(s.model, null)).toMatchObject({
					serviceAccountId: "",
					identityProviderId: "",
				})
				s.send(Msg.PickedProvider({ provider: "anthropic" }))
				expect(providerDraftOf(s.model, null).serviceAccountId).toBe("svac_saved")
			}),
		))
})
