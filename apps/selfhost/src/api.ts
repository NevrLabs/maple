/**
 * Self-hosted api server: the unmodified api route graph (`buildApp`/`makeFetch` from
 * apps/api/src/worker/http.ts) served by Bun.serve over the self-hosted ports.
 */
import { Array as Arr, Console, Context, DateTime, Effect, Layer, Option, Scope, String as Str } from "effect"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { IsolateAge } from "@maple/infra/isolate-age"
import { workerEnvLayer } from "@maple/infra/worker-runtime"
import { makeAppGraphs, makeFetch } from "../../api/src/worker/http"
import { gate } from "./gate"
import { makeHttpFetcher, makeMcpFetcher, aiWorkerPort } from "./mcp"
import { handleOidc, OidcRejection, oidcConfigFromEnv } from "./oidc"
import { mintSession, sessionKey } from "./session"
import { makeUsersStore, pgSql } from "./users"
import { pgUrlOf, selfhostEnv, selfhostPorts, setSchemaApplyRunner } from "./ports"
import { chatSessionsLayer } from "./ai/session-layer"
import { selfhostAiClients } from "./ai/clients"
import { withRequestContext } from "./request-context"
import { runSchemaApplyInline } from "./schema-apply"
import { pgQueueStore, startVcsQueue, storeProducer } from "./vcs-queue"

const env = selfhostEnv()
const pgUrl = Option.getOrNull(pgUrlOf(env))
// NevrLabs selfhost (PATCHES #6): VCS sync jobs (GitHub backfill + webhooks) go to a Postgres queue consumed below.
const vcsStore = pgUrl === null ? null : pgQueueStore(pgUrl)
if (vcsStore !== null) await vcsStore.ensureSchema()
const basePorts = selfhostPorts(env, vcsStore === null ? undefined : storeProducer(vcsStore))
// NevrLabs selfhost (PATCHES #29): `/mcp` is answered in-process (mcp.ts) and published to api's
// forward path only. The route graph keeps `AiWorkerFetcher` unbound: bound there, an incident open
// would build a live classifier client against a /internal/triage path this process answers 503.
// `MAPLE_AI_URL` wins: the AI worker then runs as its own service (workerd) and this process only
// forwards. Without it the transport stays in-process, which is the single-container case.
const aiBaseUrl = env.MAPLE_AI_URL
const sessions = chatSessionsLayer({
	dir: typeof env.MAPLE_CHAT_SESSIONS_DIR === "string" ? env.MAPLE_CHAT_SESSIONS_DIR : "data/chat-sessions",
	env,
	clients: selfhostAiClients(),
})
const aiFetcher =
	typeof aiBaseUrl === "string" && aiBaseUrl !== ""
		? makeHttpFetcher(aiBaseUrl)
		: makeMcpFetcher(env, sessions)
// The investigation path asks `ChatSessions` for a session by id. It has to be on the *route*
// graph's ports, not only on the forward path: `InvestigationService` reads it from there, and with
// it absent every start answers `no_binding` (the "agent_unavailable" a person sees).
const ports = Layer.merge(basePorts, sessions)
const forwardPorts = Layer.merge(ports, aiWorkerPort(aiFetcher))
const port = Number(env.PORT ?? 3472)

setSchemaApplyRunner((orgId, runId) => runSchemaApplyInline(orgId, runId, env))

const { fetchEffect, graphs } = await Effect.runPromise(
	Effect.gen(function* () {
		const graphs = yield* makeAppGraphs(Context.empty(), ports)
		// oxlint-disable-next-line effecttsgo/any-unknown-in-error-context -- the graphs' error type reads as any from this app: apps/api's `@/` imports resolve only under its own tsconfig.
		return { fetchEffect: yield* makeFetch(graphs.app, forwardPorts, graphs.queryApp), graphs }
	}).pipe(Effect.provide(IsolateAge.layer)),
)
const serve = Cloudflare.Workers.makeRequestHandler(fetchEffect)
const requestLayer = Layer.mergeAll(forwardPorts, workerEnvLayer(env))

// NevrLabs selfhost (PATCHES #4, #5): OIDC sign-in for any provider, the users table, and the gate that
// enforces instant revoke + the read-only viewer role in front of the unmodified route graph.
const oidc = oidcConfigFromEnv(process.env)
// Upstream #2828 signs sessions with an HKDF-derived key, not the raw root password.
const secret = sessionKey(process.env)
const orgId = typeof env.MAPLE_DEFAULT_ORG_ID === "string" ? env.MAPLE_DEFAULT_ORG_ID : "default"
const users = oidc !== null && pgUrl !== null ? makeUsersStore(pgSql(pgUrl)) : null
if (users !== null && pgUrl !== null) await pgSql(pgUrl).ensureSchema()
const signIn = async (identity: Parameters<typeof mintSession>[0]) => {
	if (users !== null) {
		const state = await users.revokeState(identity.sub)
		if (state?.disabled) throw new OidcRejection("user disabled", 403)
		await users.signIn(identity)
	}
	return mintSession(identity, orgId, secret, DateTime.toEpochSeconds(DateTime.nowUnsafe())).token
}
Effect.runSync(Console.log(
	`maple-api (selfhost) oidc ${oidc ? `on issuer=${oidc.issuer} label=${oidc.label} admin=${oidc.adminRole} viewer=${oidc.viewerRole} claim=${oidc.rolesClaim} users=${users ? "pg" : "off"}` : "off"}`,
))

// Warm both graphs so the first request isn't the cold build, and log a graph that fails to build (a port the
// selfhost does not provide) at boot rather than leaving it to the first request's 503.
void Promise.all(
	// oxlint-disable-next-line effecttsgo/any-unknown-in-error-context -- the graphs' error type reads as any from this app: apps/api's `@/` imports resolve only under its own tsconfig.
	Arr.map([graphs.app, graphs.queryApp], (graph) => Effect.runPromiseExit(graph).then((exit) => {
		if (exit._tag === "Failure") Effect.runSync(Console.error("selfhost: api route graph failed to build", exit.cause))
	})),
)

const server = Bun.serve({
	port,
	hostname: "0.0.0.0",
	idleTimeout: 120,
	async fetch(request, srv) {
		const oidcResponse = await handleOidc(request, oidc, signIn)
		if (oidcResponse) return oidcResponse
		const gated = await gate(request, { secret, users, log: (line) => Effect.runSync(Console.log(line)) })
		if (gated) return gated
		// Workers set cf-connecting-ip; the auth layer reads it for rate-limit keys.
		const forwardedFor = request.headers.get("x-forwarded-for")
		const ip = forwardedFor === null ? srv.requestIP(request)?.address : Str.trim(Str.split(forwardedFor, ",")[0])
		const headers = new Headers(request.headers)
		if (ip && !headers.has("cf-connecting-ip")) headers.set("cf-connecting-ip", ip)
		const forwarded = new Request(request, { headers })
		const effect = serve({ kind: "Cloudflare.Workers.WorkerEvent", type: "fetch", input: forwarded }) as Effect.Effect<
			Response,
			never,
			Scope.Scope | Cloudflare.WorkerEnvironment
		>
		// oxlint-disable-next-line effecttsgo/strict-effect-provide -- the request IS the boundary the ports belong to.
		return Effect.runPromise(withRequestContext(Effect.scoped(effect).pipe(Effect.provide(requestLayer)), env))
	},
})
Effect.runSync(Console.log(`maple-api (selfhost) listening on :${server.port}`))
if (vcsStore !== null) startVcsQueue({ store: vcsStore, ports, env, workerEnv: workerEnvLayer(env) })
else Effect.runSync(Console.log("[vcs-queue] off (no MAPLE_PG_URL): VCS sync jobs are dropped"))
