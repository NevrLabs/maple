/**
 * NevrLabs selfhost: `/mcp` served in-process, on the self-hosted ports.
 *
 * Upstream the api owns the hostname and forwards `/mcp` (with the chat,
 * internal-mcp and security-audit write paths) to the maple-ai Worker over a
 * service binding, which is what keeps the OAuth issuer and its RFC 8707
 * resource identifiers on the api origin. Self-host has no Worker: the MCP
 * transport's own graph (`apps/ai/src/runtime/mcp-http-graph`: the transport,
 * the tenant resolution and the tool registry) is built here on the same ports
 * the api graph uses, and published as the `AI_WORKER` binding — so api's
 * forward, its `/.well-known/oauth-protected-resource/mcp` discovery and its
 * spans stay upstream's, and a client's resource is this origin's `…/mcp`.
 *
 * The chat and triage routes stay unavailable: they run on maple-ai's Durable
 * Object and its model bindings, which self-host does not have. The tool
 * executor also stays lazy (`McpToolExecutorLoader`): a cold `initialize` does
 * not build it, the first `tools/call` does.
 */
import { Context, Effect, Layer } from "effect"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { API_CORS_RESPONSE_HEADERS } from "@maple/backend/http/api-cors"
import { AfterResponse } from "@maple/backend/platform/after-response"
import { DatabasePgLive } from "@maple/backend/platform/DatabasePgLive"
import { withPgConnectionScope } from "@maple/backend/platform/pg-connection-scope"
import { IsolateAge } from "@maple/infra/isolate-age"
import { waitUntilOfEvent, WorkerPlatformLive } from "@maple/infra/worker-http"
import { workerEnvLayer } from "@maple/infra/worker-runtime"
import { buildIsolateHandler } from "../../ai/src/worker/http"
import { McpToolExecutorLoader } from "../../ai/src/mcp/executor-loader"
import { AiAuthLive } from "../../ai/src/runtime/auth-graph"
import { McpRoutes } from "../../ai/src/runtime/mcp-http-graph"
import { selfhostPorts } from "./ports"
import { withRequestContext } from "./request-context"

/** The paths this process serves itself; every other ai-routed path stays maple-ai's. */
const servesMcp = (path: string): boolean => path === "/mcp" || path.startsWith("/mcp/")

const unavailable = (): Response =>
	new Response("maple-ai is unavailable", { status: 503, headers: API_CORS_RESPONSE_HEADERS })

/**
 * The `/mcp` graph as one request handler.
 *
 * `apps/ai/src/worker/http.ts`'s `buildMcpApp` composes the same layers against
 * the AI Worker's own ports; this repeats that composition over the self-hosted
 * ports and wraps a request the way api's `makeFetch` does — one Postgres
 * connection for the request, and audit writes and the executor prewarm handed
 * to the event's `waitUntil`. The transport's own router answers its CORS
 * preflight; `/health` is the api's, not this path's.
 */
const buildServe = (env: Record<string, unknown>) =>
	Effect.gen(function* () {
		const ports = selfhostPorts(env)
		const transport = yield* buildIsolateHandler(
			Context.empty(),
			McpRoutes.pipe(
				Layer.provideMerge(McpToolExecutorLoader.layer),
				Layer.provideMerge(AiAuthLive),
				Layer.provideMerge(WorkerPlatformLive),
				Layer.provideMerge(DatabasePgLive),
				Layer.provide(ports),
			),
		)
		const fetchEffect = Effect.gen(function* () {
			const afterResponse = yield* waitUntilOfEvent
			return yield* withPgConnectionScope(transport).pipe(
				Effect.provideService(AfterResponse, afterResponse),
			)
		}).pipe(Effect.provide(ports))
		return {
			serve: Cloudflare.Workers.makeRequestHandler(fetchEffect) as (
				event: Cloudflare.Workers.WorkerEvent,
			) => Effect.Effect<Response, never, never>,
			ports,
		}
	}).pipe(Effect.provide(IsolateAge.layer))

type Ready = Effect.Success<ReturnType<typeof buildServe>>

/** What `envPorts` narrows out of the env (`isFetcher`) and what api's forward calls. */
export type InProcessFetcher = { readonly fetch: (input: RequestInfo | URL) => Promise<Response> }

/**
 * The `AI_WORKER` binding, answered in-process.
 *
 * Only `fetch` is implemented: `connect` is never reached for a service
 * binding's request.
 */
export const makeMcpFetcher = (env: Record<string, unknown>): InProcessFetcher => {
	// The env the MCP graph gets must not carry this binding: a tool that reaches
	// maple-ai (triage, a chat proposal) has to fail as unavailable, not call
	// back into its own transport.
	const { AI_WORKER: _self, ...graphEnv } = env
	let ready: Promise<Ready> | undefined
	const fetcher = {
		fetch: async (input: RequestInfo | URL): Promise<Response> => {
			const request = input instanceof Request ? input : new Request(input)
			const path = new URL(request.url).pathname
			if (!servesMcp(path)) return unavailable()
			ready ??= Effect.runPromise(buildServe(graphEnv)).catch((cause) => {
				// Reject this request and build again on the next one: a port that
				// only fails at boot (no database yet) must not latch.
				ready = undefined
				console.error("selfhost: /mcp graph failed to build", cause)
				throw cause
			})
			const { serve, ports } = await ready
			return Effect.runPromise(
				// `withRequestContext` is what api.ts gives its own requests: the event's
				// `waitUntil`, which the transport's audit writes and executor prewarm need.
				withRequestContext(
					Effect.scoped(
						serve({ kind: "Cloudflare.Workers.WorkerEvent", type: "fetch", input: request }).pipe(
							Effect.provide(Layer.mergeAll(ports, workerEnvLayer(graphEnv))),
						),
					),
					graphEnv,
				),
			).catch((cause) => {
				console.error(`selfhost: /mcp ${request.method} failed`, cause)
				return unavailable()
			})
		},
	}
	return fetcher
}
