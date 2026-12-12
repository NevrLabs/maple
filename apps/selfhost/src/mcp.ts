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
 * The chat and triage routes stay unavailable: they run on maple-ai's Durable
 * Object and its model bindings, which self-host does not have. The tool
 * executor also stays lazy (`McpToolExecutorLoader`): a cold `initialize` does
 * not build it, the first `tools/call` does.
 */
import { Context, Duration, Effect, Layer, Option, Scope } from "effect"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { API_CORS_RESPONSE_HEADERS } from "@maple/backend/http/api-cors"
import { AiWorkerFetcher, ChatSessions } from "@maple/backend/platform/bindings"
import { AfterResponse } from "@maple/backend/platform/after-response"
import { DatabasePgLive } from "@maple/backend/platform/DatabasePgLive"
import { withPgConnectionScope } from "@maple/backend/platform/pg-connection-scope"
import { waitUntilOfEvent, WorkerPlatformLive } from "@maple/infra/worker-http"
import { workerEnvLayer } from "@maple/infra/worker-runtime"
import { buildIsolateHandler } from "../../ai/src/worker/http"
import { ChatSessionsRouter } from "../../ai/src/routes/chat-sessions.http"
import { type ChatSessionsOptions, chatSessionsService } from "./ai/session-layer"
import { McpToolExecutorLoader } from "../../ai/src/mcp/executor-loader"
import { McpToolCallDeadline } from "../../ai/src/mcp/transport/stateless-http"
import { AiAuthLive } from "../../ai/src/runtime/auth-graph"
import { McpRoutes } from "../../ai/src/runtime/mcp-http-graph"
import { selfhostPorts } from "./ports"
import { withRequestContext } from "./request-context"

/** The one path this process serves; the MCP router registers `/mcp` and Effect's router also answers `/mcp/`. */
const MCP_PATH = "/mcp"
const servesMcp = (path: string): boolean => path === MCP_PATH || path === `${MCP_PATH}/`

/**
 * A `tools/call` stops at 85 s, under Cloudflare's 100 s origin read timeout and Bun's 120 s
 * `idleTimeout`, so a too-expensive query comes back as the transport's own JSON-RPC answer
 * instead of a bodyless 524.
 */
const TOOL_CALL_DEADLINE = { deadline: Duration.seconds(85), interruptGrace: Duration.seconds(5) }

const unavailable = (): Response =>
	new Response("maple-ai is unavailable", { status: 503, headers: API_CORS_RESPONSE_HEADERS })

/** Distinct from the gate's 503: this transport answered, and has nothing to answer with. */
const noSessions = (): Response =>
	new Response("chat sessions are not configured", { status: 501, headers: API_CORS_RESPONSE_HEADERS })

/** The paths this transport answers, and nothing else: `/mcp`, and the chat routes the api forwards. */
export const servesAi = (path: string): boolean =>
	servesMcp(path) || path.startsWith("/api/chat/")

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
const buildServe = (env: Record<string, unknown>, sessions: ChatSessionsOptions | undefined) =>
	Effect.gen(function* () {
		const ports = selfhostPorts(env)
		const transport = yield* buildIsolateHandler(
			Context.empty(),
			McpRoutes.pipe(
				Layer.provideMerge(McpToolExecutorLoader.layer),
				Layer.provideMerge(AiAuthLive),
				Layer.provideMerge(WorkerPlatformLive),
				Layer.provideMerge(DatabasePgLive),
				Layer.provideMerge(Layer.succeed(McpToolCallDeadline, TOOL_CALL_DEADLINE)),
				Layer.provide(ports),
			),
		)
		// The chat and transcript routes, on their own graph: the worker's router over the sessions
		// this process already answers, so a transcript reads the file the turn wrote.
		const chatTransport = yield* Effect.cached(
			sessions === undefined
				? Effect.succeed(null)
				: buildIsolateHandler(
				Context.empty(),
				ChatSessionsRouter.pipe(
					Layer.provideMerge(AiAuthLive),
					Layer.provideMerge(WorkerPlatformLive),
					Layer.provideMerge(DatabasePgLive),
					Layer.provideMerge(Layer.succeed(ChatSessions, chatSessionsService(sessions))),
						Layer.provide(ports),
					),
				),
		)
		const fetchEffect = Effect.gen(function* () {
			const afterResponse = yield* waitUntilOfEvent
			// `/mcp` keeps its own graph, exactly as the worker wires it; everything else is the app.
			const dispatch = ((event: Parameters<Serve>[0]) => {
				const { pathname } = new URL((event.input as Request).url)
				if (servesMcp(pathname)) return transport(event)
				if (pathname.startsWith("/api/chat/"))
					return Effect.flatMap(chatTransport, (chat) => chat === null ? Effect.succeed(noSessions()) : chat(event)).pipe(
						// Named in the api's log, which is where this deployment's errors are read.
						Effect.catchAllCause((cause) =>
							Effect.zipRight(
								Effect.logError(`selfhost: chat route ${pathname} failed`, cause),
								Effect.succeed(unavailable()),
							),
						),
					)
				return Effect.succeed(unavailable())
			}) as Serve
			return yield* withPgConnectionScope(dispatch).pipe(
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
export const makeMcpFetcher = (
	env: Record<string, unknown>,
	sessions?: ChatSessionsOptions,
): InProcessFetcher => {
	// The env the MCP graph gets must not carry this binding: a tool that reaches
	// maple-ai (triage, a chat proposal) has to fail as unavailable, not call
	// back into its own transport.
	const { AI_WORKER: _self, ...graphEnv } = env
	let ready: Promise<Ready> | undefined
	return {
		fetch: async (input, init) => {
			const request = input instanceof Request && init === undefined ? input : new Request(input, init)
			if (!servesAi(new URL(request.url).pathname)) return unavailable()
			ready ??= Effect.runPromise(buildServe(graphEnv, sessions)).catch((cause) => {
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
