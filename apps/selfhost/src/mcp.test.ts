import { expect, test } from "bun:test"
import { makeMcpFetcher } from "./mcp"

// `/mcp` and the chat routes are served in-process (PATCHES #29, #49); everything else maple-ai
// serves — the internal turn routes, the security audit — stays unavailable, and answers its 503
// without building a graph, so a stray request never pays for one.
const post = (fetcher: ReturnType<typeof makeMcpFetcher>, path: string) =>
	fetcher.fetch(new Request(`https://monitoring.example${path}`, { method: "POST" }))

test("the internal routes stay unavailable, without building a graph", async () => {
	const fetcher = makeMcpFetcher({})
	for (const path of ["/internal/chat/turn", "/internal/mcp/tools", "/api/security-audit/runs"]) {
		const response = await post(fetcher, path)
		expect(response.status).toBe(503)
		expect(await response.text()).toBe("maple-ai is unavailable")
		// A browser's chat call reaches this path: the 503 keeps api's CORS headers.
		expect(response.headers.get("access-control-allow-origin")).not.toBeNull()
	}
})

test("the chat routes are the transport's, not the gate's", async () => {
	// No sessions given: the chat graph has nothing to answer over, so the 503 comes from the
	// dispatch. Before PATCHES #49 the gate answered first and the chat graph was never reached.
	const response = await post(makeMcpFetcher({}), "/api/chat/sessions/org:inv-1/history")
	expect(response.status).toBe(503)
	expect(await response.text()).toBe("maple-ai is unavailable")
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
