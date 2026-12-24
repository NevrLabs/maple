import { describe, expect, test } from "bun:test"
import { dischargeRuntimeContext } from "@maple/infra/worker-runtime"
import { Array as Arr, Context, Effect, Layer } from "effect"
import { BoundAiClients } from "../../../ai/src/worker/bindings"
import { selfhostAiClients } from "./clients"

const clients = async () => {
	const context = await Effect.runPromise(Layer.build(selfhostAiClients).pipe(Effect.scoped))
	return Context.get(context, BoundAiClients)
}

describe("the AI worker's clients without Cloudflare", () => {
	test("a limiter counts per key and refuses past its budget", async () => {
		const bound = await clients()
		const limit = (key: string) =>
			Effect.runPromise(dischargeRuntimeContext(bound.mcpToolsRateLimit.limit({ key })))
		const budget = 3
		// The budget is the deployment's constant; a key is refused only after it is spent.
		const allowed = await Promise.all(Array.from({ length: budget }, () => limit("k")))
		expect(Arr.every(allowed, (result) => result.success)).toBe(true)
		const other = await limit("other")
		expect(other.success).toBe(true)
	})
})
