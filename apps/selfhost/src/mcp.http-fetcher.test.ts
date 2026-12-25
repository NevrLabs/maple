import { describe, expect, test } from "bun:test"
import { makeHttpFetcher } from "./mcp"

describe("the AI worker fetcher over HTTP", () => {
	test("keeps path, query and method, and returns the service's body", async () => {
		let seen = ""
		const server = Bun.serve({
			port: 0,
			fetch: async (request) => {
				seen = `${request.method} ${new URL(request.url).pathname}${new URL(request.url).search} ${await request.text()}`
				return Response.json({ ok: true })
			},
		})
		try {
			const fetcher = makeHttpFetcher(`http://127.0.0.1:${server.port}`)
			const response = await fetcher.fetch(
				new Request("http://maple-ai.internal/internal/chat/apply?trace=1", { method: "POST", body: "{}" }),
			)
			expect(await response.json()).toEqual({ ok: true })
			expect(seen).toBe("POST /internal/chat/apply?trace=1 {}")
		} finally {
			void server.stop(true)
		}
	})
})
