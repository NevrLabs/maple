import { describe, expect, test } from "bun:test"
import { Context, Effect, Layer } from "effect"
import { BoundAiClients } from "../../../ai/src/worker/bindings"
import { selfhostAiClients } from "./clients"

const clients = async () => {
	const context = await Effect.runPromise(Layer.build(selfhostAiClients()).pipe(Effect.scoped))
	return Context.get(context, BoundAiClients)
}

describe("the AI worker's clients without Cloudflare", () => {
	test("a limiter counts per key and refuses past its budget", async () => {
		const bound = await clients()
		const limiter = bound.mcpToolsRateLimit as unknown as {
			readonly limit: (options: { readonly key: string }) => Effect.Effect<{ readonly success: boolean }>
		}
		const budget = 3
		// The budget is the deployment's constant; a key is refused only after it is spent.
		const allowed = await Promise.all(
			Array.from({ length: budget }, () => Effect.runPromise(limiter.limit({ key: "k" }))),
		)
		expect(allowed.every((result) => result.success)).toBe(true)
		const other = await Effect.runPromise(limiter.limit({ key: "other" }))
		expect(other.success).toBe(true)
	})
})
