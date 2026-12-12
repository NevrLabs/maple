/**
 * NevrLabs selfhost: `/mcp` served in-process, on the self-hosted ports.
 *
 * Upstream the api owns the hostname and forwards `/mcp` to the maple-ai Worker
 * over a service binding, which is what keeps the OAuth issuer and its RFC 8707
 * resource identifiers on the api origin. Self-host has no Worker: the MCP
 * transport's own graph (`apps/ai/src/runtime/mcp-http-graph`: the transport,
 * the tenant resolution and the tool registry) is built here on the same ports
 * the api graph uses, and published as the `AI_WORKER` binding — so api's own
 * forward, its `/.well-known/oauth-protected-resource/mcp` discovery and its
 * spans stay upstream's, and a client's resource is this origin's `…/mcp`.
 *
 * The chat and transcript routes are the same worker graph, so they are served here too: their
 * sessions are `ChatSession` objects over SQLite files (see `./ai/session-layer`), handed to the
 * graph as the namespace it expects. Nothing is forwarded anywhere.
 */
import { Context, Duration, Effect, Layer, Option, Scope } from "effect"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { API_CORS_RESPONSE_HEADERS } from "@maple/backend/http/api-cors"
import { type ChatSessionNamespace } from "@maple/backend/platform/chat-sessions"
import { aiPorts } from "../../ai/src/worker/bindings"
import { selfhostAiClientValues } from "./ai/clients"
import { AiWorkerFetcher } from "@maple/backend/platform/bindings"
import { AfterResponse } from "@maple/backend/platform/after-response"
import { withPgConnectionScope } from "@maple/backend/platform/pg-connection-scope"
import { waitUntilOfEvent } from "@maple/infra/worker-http"
import { workerEnvLayer } from "@maple/infra/worker-runtime"
import { buildApp } from "../../ai/src/worker/http"
import { withRequestContext } from "./request-context"

/** The one path this process serves; the MCP router registers `/mcp` and Effect's router also answers `/mcp/`. */
const MCP_PATH = "/mcp"

/**
 * A `tools/call` stops at 85 s, under Cloudflare's 100 s origin read timeout and Bun's 120 s
 * `idleTimeout`, so a too-expensive query comes back as the transport's own JSON-RPC answer
 * instead of a bodyless 524.
 */
const TOOL_CALL_DEADLINE = { deadline: Duration.seconds(85), interruptGrace: Duration.seconds(5) }

const unavailable = (): Response =>
	new Response("maple-ai is unavailable", { status: 503, headers: API_CORS_RESPONSE_HEADERS })

/** The bridge's per-request entry, typed as api.ts types its own. */
type Serve = (
	event: Cloudflare.Workers.WorkerEvent,
) => Effect.Effect<Response, never, Scope.Scope | Cloudflare.WorkerEnvironment>

/**
 * The `/mcp` graph as one request handler.
 *
 * `apps/ai/src/worker/http.ts`'s `buildMcpApp` composes the same layers against
 * the AI Worker's own ports; this repeats that composition over the self-hosted
 * ports and wraps a request the way api's `makeFetch` does: one Postgres
 * connection for the request, and the executor's background prewarm handed to
 * the event's `waitUntil`. Preflights never arrive here — api's `makeFetch`
 * answers `OPTIONS` before it forwards — and neither does `/health`.
 */
const buildServe = (env: Record<string, unknown>, namespace: ChatSessionNamespace) =>
	Effect.gen(function* () {
		// Every AI worker route, not only `/mcp`: chat and the transcript are the same graph, and a
		// request the api forwards must find them here.
		const ports = aiPorts(selfhostAiClientValues(), env, Option.none(), namespace)
		const transport = yield* buildApp(Context.empty(), ports)
		const fetchEffect = Effect.gen(function* () {
			const afterResponse = yield* waitUntilOfEvent
			return yield* withPgConnectionScope(transport).pipe(
				Effect.provideService(AfterResponse, afterResponse),
			)
		}).pipe(Effect.provide(ports))
		return {
			serve: Cloudflare.Workers.makeRequestHandler(fetchEffect) as Serve,
			// Built once here; api.ts hoists its own request layer the same way.
			runLayer: Layer.mergeAll(ports, workerEnvLayer(env)),
		}
	})

type Ready = Effect.Success<ReturnType<typeof buildServe>>

/** What `envPorts` narrows out of the env (`isFetcher`) and what api's forward calls. */
export type InProcessFetcher = {
	readonly fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
}

/**
 * The `AI_WORKER` binding, answered in-process.
 *
 * Only `fetch` is implemented: `connect` is never reached for a service
 * binding's request. A graph that cannot build answers the api's own 503 and is
 * rebuilt on the next request.
 */
export const makeMcpFetcher = (env: Record<string, unknown>, namespace: ChatSessionNamespace): InProcessFetcher => {
	// The env the MCP graph gets must not carry this binding: a tool that reaches
	// maple-ai (triage, a chat proposal) has to fail as unavailable, not call
	// back into its own transport.
	const { AI_WORKER: _self, ...graphEnv } = env
	let ready: Promise<Ready> | undefined
	return {
		fetch: async (input, init) => {
			const request = input instanceof Request && init === undefined ? input : new Request(input, init)
			ready ??= Effect.runPromise(buildServe(graphEnv, namespace)).catch((cause) => {
				// Reject this request and build again on the next one: a port that
				// only fails at boot (no database yet) must not latch.
				ready = undefined
				console.error("selfhost: /mcp graph failed to build", cause)
				throw cause
			})
			let built: Ready
			try {
				built = await ready
			} catch {
				return unavailable()
			}
			const effect = built.serve({ kind: "Cloudflare.Workers.WorkerEvent", type: "fetch", input: request })
			return Effect.runPromise(
				// `withRequestContext` is what api.ts gives its own requests: the event's
				// `waitUntil`, which the executor's prewarm needs.
				withRequestContext(Effect.scoped(effect).pipe(Effect.provide(built.runLayer)), graphEnv),
			).catch((cause) => {
				console.error(`selfhost: /mcp ${request.method} failed`, cause)
				return unavailable()
			})
		},
	}
}

/**
 * The port api.ts publishes, so its forward finds the transport. One cast: the port's value type
 * is Cloudflare's `Fetcher`, and a service-binding request only ever calls `fetch`.
 */
export const aiWorkerPort = (fetcher: InProcessFetcher): Layer.Layer<AiWorkerFetcher> =>
	Layer.succeed(AiWorkerFetcher, Option.some(fetcher as never))

/**
 * The `AI_WORKER` binding over HTTP, for a stack that runs `apps/ai` as its own service (the
 * workerd container) instead of inside this process. Path, query and method survive the hop,
 * which is all the ports' forward reads.
 */
export const makeHttpFetcher = (baseUrl: string): InProcessFetcher => ({
	fetch: async (input, init) => {
		const request = input instanceof Request && init === undefined ? input : new Request(input, init)
		const url = new URL(request.url)
		return fetch(new URL(`${url.pathname}${url.search}`, baseUrl), request)
	},
})
