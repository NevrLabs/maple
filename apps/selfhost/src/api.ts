/**
 * Self-hosted api server: the unmodified api route graph (`buildApp`/`makeFetch` from
 * apps/api/src/worker/http.ts) served by Bun.serve over the self-hosted ports.
 */
import { Context, Effect, Layer, Scope } from "effect"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { IsolateAge } from "@maple/infra/isolate-age"
import { workerEnvLayer } from "@maple/infra/worker-runtime"
import { makeAppGraphs, makeFetch } from "../../api/src/worker/http"
import { gate } from "./gate"
import { makeHttpFetcher, makeMcpFetcher, aiWorkerPort } from "./mcp"
import { handleOidc, OidcRejection, oidcConfigFromEnv } from "./oidc"
import { mintSession, sessionKey } from "./session"
import { makeUsersStore, pgSql } from "./users"
import { selfhostEnv, selfhostPorts, setSchemaApplyRunner } from "./ports"
import { chatSessionsLayer, chatSessionsNamespace } from "./ai/session-layer"
import { selfhostAiClients } from "./ai/clients"
import { withRequestContext } from "./request-context"
import { runSchemaApplyInline } from "./schema-apply"
import { pgQueueStore, startVcsQueue, storeProducer } from "./vcs-queue"

const env = selfhostEnv()
// NevrLabs selfhost (PATCHES #6): VCS sync jobs (GitHub backfill + webhooks) go to a Postgres queue consumed below.
const vcsStore = process.env.MAPLE_PG_URL ? pgQueueStore(process.env.MAPLE_PG_URL) : null
if (vcsStore !== null) await vcsStore.ensureSchema()
const basePorts = selfhostPorts(env, vcsStore === null ? undefined : storeProducer(vcsStore))
// NevrLabs selfhost (PATCHES #29): `/mcp` is answered in-process (mcp.ts) and published to api's
// forward path only. The route graph keeps `AiWorkerFetcher` unbound: bound there, an incident open
// would build a live classifier client against a /internal/triage path this process answers 503.
// `MAPLE_AI_URL` wins: the AI worker then runs as its own service (workerd) and this process only
// forwards. Without it the transport stays in-process, which is the single-container case.
const aiBaseUrl = env.MAPLE_AI_URL
const chatSessionsOptions = {
	dir: process.env.MAPLE_CHAT_SESSIONS_DIR ?? "data/chat-sessions",
	env,
	clients: selfhostAiClients(),
}
const aiFetcher =
	typeof aiBaseUrl === "string" && aiBaseUrl !== ""
		? makeHttpFetcher(aiBaseUrl)
		: makeMcpFetcher(env, chatSessionsNamespace(chatSessionsOptions))
// The investigation path asks `ChatSessions` for a session by id. It has to be on the *route*
// graph's ports, not only on the forward path: `InvestigationService` reads it from there, and with
// it absent every start answers `no_binding` (the "agent_unavailable" a person sees).
const ports = Layer.merge(basePorts, chatSessionsLayer(chatSessionsOptions))
const forwardPorts = Layer.merge(ports, aiWorkerPort(aiFetcher))
const port = Number(process.env.PORT ?? 3472)

setSchemaApplyRunner((orgId, runId) => runSchemaApplyInline(orgId, runId, env))

const { fetchEffect, graphs } = await Effect.runPromise(
	Effect.gen(function* () {
		const graphs = yield* makeAppGraphs(Context.empty(), ports)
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
const orgId = process.env.MAPLE_DEFAULT_ORG_ID ?? "default"
const users = oidc !== null && process.env.MAPLE_PG_URL ? makeUsersStore(pgSql(process.env.MAPLE_PG_URL)) : null
if (users !== null) await pgSql(process.env.MAPLE_PG_URL!).ensureSchema()
const signIn = async (identity: Parameters<typeof mintSession>[0]) => {
	if (users !== null) {
		const state = await users.revokeState(identity.sub)
		if (state?.disabled) throw new OidcRejection("user disabled", 403)
		await users.signIn(identity)
	}
	return mintSession(identity, orgId, secret, Math.floor(Date.now() / 1000)).token
}
console.log(
	`maple-api (selfhost) oidc ${oidc ? `on issuer=${oidc.issuer} label=${oidc.label} admin=${oidc.adminRole} viewer=${oidc.viewerRole} claim=${oidc.rolesClaim} users=${users ? "pg" : "off"}` : "off"}`,
)

// Warm both graphs so the first request isn't the cold build, and log a graph that fails to build (a port the
// selfhost does not provide) at boot rather than leaving it to the first request's 503.
void Promise.all(
	[graphs.app, graphs.queryApp].map((graph) =>
		Effect.runPromise(Effect.exit(graph)).then((exit) => {
			if (exit._tag === "Failure") console.error("selfhost: api route graph failed to build", exit.cause)
		}),
	),
)

const server = Bun.serve({
	port,
	hostname: "0.0.0.0",
	idleTimeout: 120,
	async fetch(request, srv) {
		const oidcResponse = await handleOidc(request, oidc, signIn)
		if (oidcResponse) return oidcResponse
		const gated = await gate(request, { secret, users, log: (line) => console.log(line) })
		if (gated) return gated
		// Workers set cf-connecting-ip; the auth layer reads it for rate-limit keys.
		const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? srv.requestIP(request)?.address
		const headers = new Headers(request.headers)
		if (ip && !headers.has("cf-connecting-ip")) headers.set("cf-connecting-ip", ip)
		const forwarded = new Request(request, { headers })
		const effect = serve({ kind: "Cloudflare.Workers.WorkerEvent", type: "fetch", input: forwarded }) as Effect.Effect<
			Response,
			never,
			Scope.Scope | Cloudflare.WorkerEnvironment
		>
		return Effect.runPromise(withRequestContext(Effect.scoped(effect).pipe(Effect.provide(requestLayer)), env))
	},
})
console.log(`maple-api (selfhost) listening on :${server.port}`)
if (vcsStore !== null) startVcsQueue({ store: vcsStore, ports, env, workerEnv: workerEnvLayer(env) })
else console.log("[vcs-queue] off (no MAPLE_PG_URL): VCS sync jobs are dropped")
