// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
import { ModelProviderUpdateRequest } from "@maple/domain/http"
import type { ModelFederation } from "@maple/domain/model-provider"
import { Schema } from "effect"
import { describe, expect, it } from "vitest"
import { ProviderSaveArgs, providerRequestOf } from "./AiTab"

describe("saving the model provider", () => {
	it("a federated save reaches the wire: declared by the command's args and carried by the request", () => {
		const federation: ModelFederation = { identityProviderId: "wip_1", serviceAccountId: "sa_1" }
		// Decoded by the command's own argument schema, as the runtime does before the handler.
		const args = Schema.decodeUnknownSync(ProviderSaveArgs)({
			provider: "openai",
			protocol: "openai",
			credential: "workload_identity",
			federation,
		})
		const wire = Schema.encodeSync(ModelProviderUpdateRequest)(providerRequestOf(args))
		expect(wire).toMatchObject({ provider: "openai", credential: "workload_identity", federation })
	})

	it("an API-key save carries no federation, and no endpoint or model nobody typed", () => {
		// Decoded by the command's own argument schema, as the runtime does before the handler.
		const args = Schema.decodeUnknownSync(ProviderSaveArgs)({
			provider: "anthropic",
			protocol: "anthropic",
			credential: "api_key",
			apiKey: "sk-1",
		})
		const wire = Schema.encodeSync(ModelProviderUpdateRequest)(providerRequestOf(args))
		expect(wire).toEqual({ provider: "anthropic", protocol: "anthropic", credential: "api_key", apiKey: "sk-1" })
	})
})
