/** Self-host AI binding. Select a router before building its HTTP Effect; only the outer bridge handles Worker events. */
import { Console, Context, Duration, Effect, Layer, Option, Scope, String as Str } from "effect"
import { HttpRouter } from "effect/http"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { API_CORS_OPTIONS, API_CORS_RESPONSE_HEADERS } from "@maple/backend-platform/http/api-cors"
import { AiWorkerFetcher, type ChatSessions } from "@maple/backend-platform/bindings"
import { provideAfterResponse } from "@maple/backend-platform/after-response"
import { DatabasePgLive } from "@maple/backend-platform/DatabasePgLive"
import { withPgConnectionScope } from "@maple/backend-platform/pg-connection-scope"
import { cachedRecoverable } from "@maple/infra/cached-recoverable"
import { waitUntilOfEvent, WorkerPlatformLive } from "@maple/infra/worker-http"
import { workerEnvLayer } from "@maple/infra/worker-runtime"
import { buildIsolateHandler } from "../../ai/src/worker/http"
import { ChatSessionsRouter } from "../../ai/src/routes/chat-sessions.http"
import { McpToolExecutorLoader } from "../../ai/src/mcp/executor-loader"
import { McpToolCallDeadline } from "../../ai/src/mcp/transport/stateless-http"
import { AiAuthLive } from "../../ai/src/runtime/auth-graph"
import { McpRoutes } from "../../ai/src/runtime/mcp-http-graph"
import { selfhostPorts } from "./ports"
import { withRequestContext } from "./request-context"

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
export const servesAi = (path: string): boolean => servesMcp(path) || Str.startsWith(path, "/api/chat/")

/** The bridge's per-request entry, typed as api.ts types its own. */
type Serve = (event: {
	kind: "Cloudflare.Workers.WorkerEvent"
	type: "fetch"
	input: Request
}) => Effect.Effect<Response, never, Scope.Scope | Cloudflare.WorkerEnvironment>

const buildServe = (env: Record<string, unknown>, sessions?: Layer.Layer<ChatSessions>) =>
	Effect.gen(function* () {
		const ports = selfhostPorts(env)
		const routes =
			sessions === undefined
				? McpRoutes.pipe(
						Layer.provide(McpToolExecutorLoader.layer),
						Layer.provide(Layer.succeed(McpToolCallDeadline, TOOL_CALL_DEADLINE)),
					)
				: ChatSessionsRouter.pipe(
						Layer.provide(sessions),
						// A dashboard on another origin than `MAPLE_API_BASE_URL` reads these answers in a browser.
						Layer.provideMerge(HttpRouter.cors(API_CORS_OPTIONS)),
					)
		const transport = yield* buildIsolateHandler(
			Context.empty(),
			routes.pipe(
				Layer.provideMerge(AiAuthLive),
				Layer.provideMerge(WorkerPlatformLive),
				Layer.provideMerge(DatabasePgLive),
				Layer.provide(ports),
			),
		)
		const fetchEffect = Effect.gen(function* () {
			const afterResponse = yield* waitUntilOfEvent
			return yield* withPgConnectionScope(transport).pipe(provideAfterResponse(afterResponse))
			// oxlint-disable-next-line effecttsgo/strict-effect-provide -- this function is the composition root: it builds the ports and the graph that reads them.
		}).pipe(Effect.provide(ports))
		return {
			serve: Cloudflare.Workers.makeRequestHandler(fetchEffect) as Serve,
			// Built once here; api.ts hoists its own request layer the same way.
			runLayer: Layer.mergeAll(ports, workerEnvLayer(env)),
		}
	})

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
	sessions?: Layer.Layer<ChatSessions>,
): InProcessFetcher => {
	// The env the MCP graph gets must not carry this binding: a tool that reaches
	// maple-ai (triage, a chat proposal) has to fail as unavailable, not call
	// back into its own transport.
	const { AI_WORKER: _self, ...graphEnv } = env
	const mcp = Effect.runSync(cachedRecoverable(buildServe(graphEnv)))
	const chat = sessions && Effect.runSync(cachedRecoverable(buildServe(graphEnv, sessions)))
	return {
		fetch: async (input, init) => {
			const request = input instanceof Request && init === undefined ? input : new Request(input, init)
			const path = new URL(request.url).pathname
			if (!servesAi(path)) return unavailable()
			const route = servesMcp(path) ? "mcp" : "chat"
			const graph = route === "chat" ? chat : mcp
			if (graph === undefined) return noSessions()
			const built = await Effect.runPromise(graph).catch((cause: unknown) => {
				Effect.runSync(Console.error(`selfhost: ${route} graph failed to build`, cause))
				return undefined
			})
			if (!built) return unavailable()
			const effect = built.serve({
				kind: "Cloudflare.Workers.WorkerEvent",
				type: "fetch",
				input: request,
			})
			return Effect.runPromise(
				// `withRequestContext` is what api.ts gives its own requests: the event's
				// `waitUntil`, which the executor's prewarm needs.
				// oxlint-disable-next-line effecttsgo/strict-effect-provide -- the request IS the boundary the ports belong to.
				withRequestContext(Effect.scoped(effect).pipe(Effect.provide(built.runLayer)), graphEnv),
			).catch((cause: unknown) => {
				Effect.runSync(Console.error(`selfhost: ${route} ${request.method} failed`, cause))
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
		// oxlint-disable-next-line effecttsgo/global-fetch -- a service binding: the caller's Request goes out and the Response comes back untouched, streams included.
		return fetch(new URL(`${url.pathname}${url.search}`, baseUrl), request)
	},
})
