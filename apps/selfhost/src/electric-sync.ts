/**
 * Self-hosted electric-sync server: the unmodified electric-sync shape proxy route graph
 * (apps/electric-sync, normally a Cloudflare Worker) served by Bun.serve. Same layer wiring as
 * apps/electric-sync/src/worker.ts, minus the Workers wrapper and worker telemetry.
 * Env: ELECTRIC_URL (the Electric HTTP API), MAPLE_AUTH_MODE/MAPLE_ROOT_PASSWORD/MAPLE_DEFAULT_ORG_ID, PORT.
 */
import { Effect, Layer, Option } from "effect"
import * as Config from "effect/Config"
import { FetchHttpClient, HttpRouter } from "effect/http"
import { TenantResolver } from "../../electric-sync/src/auth/TenantResolver"
import { SyncConfig } from "../../electric-sync/src/config"
import { ElectricClient } from "../../electric-sync/src/electric/ElectricClient"
import { ELECTRIC_SYNC_CORS_OPTIONS } from "../../electric-sync/src/routes/cors"
import { ElectricSyncRouter } from "../../electric-sync/src/routes/shape.http"
import { gate } from "./gate"
import { sessionKey } from "./session"
import { makeUsersStore, pgSql } from "./users"

// Boot-time env through Config: absent reads as null, a malformed PORT fails the boot.
const envString = (name: string) => Option.getOrNull(Effect.runSync(Config.option(Config.String(name))))
const port = Option.getOrElse(Effect.runSync(Config.option(Config.Int("PORT"))), () => 3476)

const AppLive = ElectricSyncRouter.pipe(
	Layer.provideMerge(HttpRouter.cors(ELECTRIC_SYNC_CORS_OPTIONS)),
	Layer.provideMerge(ElectricClient.layer.pipe(Layer.provide(FetchHttpClient.layer))),
	Layer.provideMerge(TenantResolver.layer),
	Layer.provideMerge(SyncConfig.layer),
)

const { handler } = HttpRouter.toWebHandler(AppLive, { disableLogger: true })

// NevrLabs selfhost (PATCHES #5): a disabled / signed-out-everywhere OIDC user stops syncing at once too.
// Shapes are reads, so only the revoke half of the gate applies (a viewer may sync).
const pgUrl = envString("MAPLE_PG_URL")
const users = pgUrl === null ? null : makeUsersStore(pgSql(pgUrl))
const secret = sessionKey(process.env)

const server = Bun.serve({
	port,
	hostname: "0.0.0.0",
	// Electric live long-polls hold ~20s; give headroom.
	idleTimeout: 120,
	async fetch(request) {
		const url = new URL(request.url)
		if (url.pathname === "/health") return new Response("ok")
		const refused = users === null ? null : await gate(new Request(request.url, { method: "GET", headers: request.headers }), { secret, users })
		if (refused) return refused
		return handler(request)
	},
})
Effect.runSync(Effect.logInfo(`maple-electric-sync (selfhost) listening on :${server.port}`))
