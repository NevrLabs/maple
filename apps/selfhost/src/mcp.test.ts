import { expect, test } from "bun:test"
import { makeMcpFetcher } from "./mcp"

// `/mcp` is served in-process (PATCHES #29); every other path maple-ai serves stays
// unavailable here, because self-host runs no Worker and no Durable Object. The forward
// answers its 503 without building the MCP graph — a chat request must not pay for it.
const post = (fetcher: ReturnType<typeof makeMcpFetcher>, path: string) =>
	fetcher.fetch(new Request(`https://monitoring.example${path}`, { method: "POST" }))

test("the chat and internal routes stay unavailable, without building the MCP graph", async () => {
	const fetcher = makeMcpFetcher({})
	for (const path of ["/api/chat/sessions", "/internal/chat/turn", "/internal/mcp/tools", "/api/security-audit/runs"]) {
		const response = await post(fetcher, path)
		expect(response.status).toBe(503)
		expect(await response.text()).toBe("maple-ai is unavailable")
		// A browser's chat call reaches this path: the 503 keeps api's CORS headers.
		expect(response.headers.get("access-control-allow-origin")).not.toBeNull()
	}
})

test("a neighbour of /mcp is not the transport", async () => {
	const fetcher = makeMcpFetcher({})
	expect((await post(fetcher, "/mcp-x")).status).toBe(503)
	// The router registers `/mcp` (and answers `/mcp/`); a descendant is not routed to it.
	expect((await post(fetcher, "/mcp/extra")).status).toBe(503)
	expect((await fetcher.fetch(new Request("https://monitoring.example/mcp.json"))).status).toBe(503)
})

test("a graph that cannot build answers the 503 instead of rejecting the forward", async () => {
	// An unparseable database URL fails `selfhostPorts` inside the build. The forward must answer
	// what api's own forward answers, not surface a rejected service-binding call as a 500.
	const response = await post(makeMcpFetcher({ MAPLE_PG_URL: "not a url" }), "/mcp")
	expect(response.status).toBe(503)
	expect(await response.text()).toBe("maple-ai is unavailable")
})
