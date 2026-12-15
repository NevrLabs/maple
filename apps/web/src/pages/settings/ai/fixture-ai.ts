/** The AI tab's fixtures: the OpenRouter key in each standing, and the auto-triage settings. */
import { AiTriageSettingsDocument, ModelProviderDocument, OpenRouterKeyDocument } from "@maple/domain/http"
import { Schema } from "effect"

export const keyDocument = (entitled: boolean, configured: boolean) =>
	Schema.decodeSync(OpenRouterKeyDocument)({
		entitled,
		configured,
		keyHint: configured ? "a1b2" : null,
		updatedAt: null,
		updatedBy: null,
	})

export const triageDocument = (enabled = true, maxRunsPerDay = 50) =>
	Schema.decodeSync(AiTriageSettingsDocument)({
		enabled,
		maxRunsPerDay,
		maxPassesPerDay: 300,
		usage: { runs: 6, passes: 31 },
		ordinaryPaused: false,
		priorityPaused: false,
		pausedDimension: null,
		resumesAt: null,
		updatedAt: null,
		updatedBy: null,
	})

/** The org's own endpoint row: `maple` when it runs on Maple's account. */
export const providerDocument = (
	provider: "maple" | "openai" | "anthropic" | "custom" = "maple",
	/** The deployment's issuer; null stands for a deployment that cannot sign at all. */
	issuer: string | null = "https://api.maple.test/_api/oidc/models",
	credential: "api_key" | "workload_identity" = "api_key",
	/** What a saved row stores, for a card that shows a row already in use. */
	saved: {
		readonly baseUrl?: string | null
		readonly model?: string | null
		readonly federation?: ModelProviderDocument["federation"] | null
	} = {},
) =>
	Schema.decodeSync(ModelProviderDocument)({
		provider,
		protocol: provider === "anthropic" ? "anthropic" : "openai",
		baseUrl: saved.baseUrl ?? (provider === "custom" ? "https://api.example.com/v1" : null),
		model: saved.model ?? null,
		usesMapleAccount: provider === "maple",
		credential,
		keyHint: provider === "maple" || credential === "workload_identity" ? null : "a1b2",
		federation: saved.federation ?? null,
		oidcIssuer: issuer,
		oidcAudience: issuer === null ? null : "maple-models",
		updatedAt: null,
		updatedBy: null,
	})
