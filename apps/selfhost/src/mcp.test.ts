import { expect, test } from "bun:test"
import { mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DateTime } from "effect"
import { chatSessionsWithoutClients } from "./ai/session-layer"
import { mintSession, sessionKey } from "./session"
import { makeMcpFetcher, servesAi } from "./mcp"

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

test("the gate lets the chat routes through, and nothing else", () => {
	// PATCHES #49: the gate answered 503 for every path but `/mcp`, so the chat dispatch inside
	// `buildServe` could never run and the transcript page had no route at all.
	expect(servesAi("/mcp")).toBe(true)
	expect(servesAi("/mcp/")).toBe(true)
	expect(servesAi("/api/chat/sessions/org:inv-1/history")).toBe(true)
	expect(servesAi("/api/chat/sessions")).toBe(true)
	expect(servesAi("/internal/chat/turn")).toBe(false)
	expect(servesAi("/api/chat")).toBe(false)
	expect(servesAi("/mcp-x")).toBe(false)
})

test("one fetcher serves history and MCP through the request scope", async () => {
	const dir = mkdtempSync(join(tmpdir(), "chat-http-"))
	try {
		const env = {
			MAPLE_AUTH_MODE: "self_hosted",
			TINYBIRD_HOST: "https://unused.invalid",
			TINYBIRD_TOKEN: "unused",
			MAPLE_INGEST_KEY_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
			MAPLE_INGEST_KEY_LOOKUP_HMAC_KEY: Buffer.alloc(32).toString("base64"),
			MAPLE_SHARE_TOKEN_HMAC_KEY: Buffer.alloc(32).toString("base64"),
			MAPLE_ROOT_PASSWORD: crypto.randomUUID(),
			MAPLE_DEFAULT_ORG_ID: "default",
			MAPLE_PG_URL: "postgres://localhost:1/maple",
			MAPLE_API_BASE_URL: "https://monitoring.example",
		}
		const fetcher = makeMcpFetcher(env, chatSessionsWithoutClients(dir, env))
		// resolveSession proves the investigation before anything is built. This suite runs
		// without a database, so it pins what that means at the self-host boundary: a tab that
		// is not an investigation id is a 404; a real id whose row cannot be verified answers
		// the 503, not a crash and not a session. The 200-with-row path is pinned in apps/ai's
		// route suite, which runs a real (test) database.
		const unverifiable = `https://monitoring.example/api/chat/sessions/default%3Ainv-${crypto.randomUUID()}/history`
		const history = "https://monitoring.example/api/chat/sessions/default%3Ainv-1/history"
		const { token } = mintSession(
			{ sub: "test", role: "admin" },
			"default",
			sessionKey(env),
			DateTime.toEpochSeconds(DateTime.nowUnsafe()),
		)
		const headers = { authorization: `Bearer ${token}` }
		const unauthorized = await fetcher.fetch(history)
		expect(unauthorized.status).toBe(401)
		// A dashboard on another origin than `MAPLE_API_BASE_URL` reads these answers in a browser,
		// so the chat graph carries the API's CORS headers like the MCP graph does.
		expect(unauthorized.headers.get("access-control-allow-origin")).toBe("*")
		expect((await post(fetcher, "/mcp")).status).toBe(401)
		const foreign = "https://monitoring.example/api/chat/sessions/other%3Ainv-1/history"
		const notYours = await fetcher.fetch(foreign, { headers })
		expect(notYours.status).toBe(404)
		expect(notYours.headers.get("access-control-allow-origin")).toBe("*")
		expect((await fetcher.fetch(history, { headers })).status).toBe(404)
		expect((await fetcher.fetch(unverifiable, { headers })).status).toBe(503)
		expect(readdirSync(dir)).toEqual([])
	} finally {
		rmSync(dir, { recursive: true, force: true })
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
