/**
 * Self-hosted runtime ports: the seams `apiPorts()` (apps/api/src/worker/bindings.ts)
 * fills from Cloudflare bindings, filled here from plain process resources so the unmodified
 * api route graph and alerting ticks run under Bun on Kubernetes.
 *
 * Fork-only file (NevrLabs/maple `selfhost`). Upstream files are not edited.
 */
import { StatusPageStore } from "@maple/backend-alerting/status-pages/StatusPageStore"
import { envPorts } from "@maple/backend-platform/env-ports-worker"
import {
	ApiV2RateLimit,
	CancellationReviewQueueProducer,
	CliAuthRateLimit,
	DataSourceDevelopmentCallLimit,
	DataSourceProductionCallLimit,
	DataSourceSqlQueryLimit,
	EmailSender,
	MapleDbConnection,
	McpOAuthRateLimit,
	McpToolsRateLimit,
	ObjectStoreError,
	PlanetScaleWebhookQueueProducer,
	type QueueProducer,
	type RateLimiter,
	ReplayBlobBucket,
	RepoScanQueueProducer,
	SchemaApplyWorkflow,
	ShareLinkRateLimit,
	sourceMapBucketLayer,
	VcsBackfillQueueProducer,
	VcsCiQueueProducer,
	VcsSyncQueueProducer,
	type WorkflowStarter,
	WorkflowStartError,
} from "@maple/backend-platform/bindings"
import { Clock, Console, Effect, Layer, Number as Num, Option, String as Str } from "effect"
import {
	MCP_TOOLS_RATE_LIMIT_PERIOD_SECONDS,
	MCP_TOOLS_RATE_LIMIT_REQUESTS,
} from "@maple/backend-core/auth/McpToolRateLimiter"
import {
	DATA_SOURCE_CALL_LIMITS,
	DATA_SOURCE_SQL_QUERY_LIMIT,
} from "@maple/backend-integrations/data-sources/DataSourceCallBudgetLive"
import { pgStatusBindings, statusDb } from "./status-store"

/**
 * The application database URL, or `None`. An empty value is "not configured", not a URL to parse:
 * `new URL("")` throws, and a host that exported the name with no value must still boot.
 */
export const pgUrlOf = (env: Record<string, unknown>): Option.Option<string> =>
	Option.filter(
		// oxlint-disable-next-line effecttsgo/process-env -- this module is the seam that turns process.env into the Worker-style ports.
		Option.fromNullishOr(env.MAPLE_PG_URL ?? process.env.MAPLE_PG_URL),
		(value): value is string => typeof value === "string" && value.length > 0,
	)

/** Process env as the Worker env record; `MAPLE_DB` is synthesised from `MAPLE_PG_URL`. */
export const selfhostEnv = (): Record<string, unknown> => {
	const env: Record<string, unknown> = { ...process.env } satisfies Record<string, unknown>
	const pg = Option.getOrUndefined(pgUrlOf(env))
	if (pg) {
		const u = new URL(pg)
		// The shape `readMapleDbBinding` checks (packages/infra/src/cloudflare/maple-db.ts).
		env.MAPLE_DB = {
			connectionString: pg,
			host: u.hostname,
			port: Number(u.port || "5432"),
			database: Str.replace(u.pathname, /^\//, "") || "postgres",
		}
	}
	return env
}

/** A queue whose consumer is not deployed here: accepted and dropped, logged once per batch. */
const droppingQueue = (name: string): QueueProducer => ({
	sendBatch: (messages) =>
		Effect.logDebug(`selfhost: ${name} queue disabled, dropped ${messages.length} message(s)`),
})

/** A burst of distinct credentials beyond this resets the budgets rather than growing without bound. */
const LIMITER_MAX_KEYS = 10_000

/** Fixed-window in-memory limiter (single replica). */
const memoryLimiter = (limit: number, periodSeconds: number): RateLimiter => {
	const windows = new Map<string, { start: number; count: number }>()
	const periodMs = Num.multiply(periodSeconds, 1000)
	return {
		limit: (key) =>
			Effect.map(Clock.currentTimeMillis, (now) => {
				const w = windows.get(key)
				if (!w || Num.subtract(now, w.start) >= periodMs) {
					// Keys are per credential, and MCP OAuth access tokens rotate hourly with a fresh id,
					// so stale windows must leave the map. Swept only when it grows past the cap; a burst
					// of more distinct live keys than the cap clears the map (one window of generous
					// budgets) instead of unbounded memory. Per process: one replica serves the budgets.
					if (windows.size >= LIMITER_MAX_KEYS) {
						for (const [k, v] of windows) if (Num.subtract(now, v.start) >= periodMs) windows.delete(k)
						if (windows.size >= LIMITER_MAX_KEYS) windows.clear()
					}
					windows.set(key, { start: now, count: 1 })
					return { success: true }
				}
				w.count = Num.increment(w.count)
				return { success: w.count <= limit }
			}),
	}
}

/**
 * Schema apply. The Cloudflare Workflow is replaced by an in-process runner injected by the
 * entrypoint (it needs the full route graph's services); until injected, starts fail typed.
 */
export type SchemaApplyRunner = (orgId: string, runId: string) => Promise<void>
let schemaApplyRunner: SchemaApplyRunner | undefined
export const setSchemaApplyRunner = (runner: SchemaApplyRunner) => {
	schemaApplyRunner = runner
}
const schemaApplyStarter: WorkflowStarter<{ readonly orgId: string; readonly runId: string }> = {
	create: (params) =>
		schemaApplyRunner === undefined
			? Effect.fail(new WorkflowStartError({ message: "selfhost: schema apply runner not ready", cause: undefined }))
			: Effect.sync(() => {
					// Fire and forget, as a Workflow start is: the UI polls the run row.
					void schemaApplyRunner?.(params.orgId, params.runId).catch((error: unknown) =>
						Effect.runSync(Console.error("selfhost: schema apply run failed", error)),
					)
				}),
}

/** Status-page storage shared by api, alerting and the status server (PATCHES #9). */
export const selfhostStatusBindings = (() => {
	let bindings: ReturnType<typeof pgStatusBindings> | null | undefined
	return () => {
		if (bindings === undefined)
			bindings = Option.getOrNull(Option.map(pgUrlOf(process.env), (url) => pgStatusBindings(statusDb(url))))
		return bindings
	}
})()

const statusPageStoreLayer = () => {
	const bindings = selfhostStatusBindings()
	return bindings === null ? StatusPageStore.inMemory : StatusPageStore.fromBindings(bindings.kv, bindings.bucket)
}

const sourceMapsUnavailable = () => Effect.fail(new ObjectStoreError({
	message: "Source map storage is not configured on selfhost",
	cause: undefined,
}))

/**
 * Every in-memory limiter, created once for the process: the api graph and the MCP graph each build
 * `selfhostPorts`, and two instances of one budget would silently double it. One replica serves them.
 */
const limiters = {
	shareLink: memoryLimiter(6000, 60),
	apiV2: memoryLimiter(600, 60),
	cliAuth: memoryLimiter(30, 60),
	mcpOAuth: memoryLimiter(60, 60),
	mcpTools: memoryLimiter(MCP_TOOLS_RATE_LIMIT_REQUESTS, MCP_TOOLS_RATE_LIMIT_PERIOD_SECONDS),
	// The connected-data-source budgets the api and the MCP tools share, at upstream's own sizes:
	// without them `query_data_source` fails open on a source every other caller is rationing.
	dataSourceProduction: memoryLimiter(DATA_SOURCE_CALL_LIMITS.production.limit, DATA_SOURCE_CALL_LIMITS.production.period),
	dataSourceDevelopment: memoryLimiter(DATA_SOURCE_CALL_LIMITS.development.limit, DATA_SOURCE_CALL_LIMITS.development.period),
	dataSourceSqlQuery: memoryLimiter(DATA_SOURCE_SQL_QUERY_LIMIT.limit, DATA_SOURCE_SQL_QUERY_LIMIT.period),
}

/** : the Postgres-backed queue (vcs-queue.ts, PATCHES #6); without it VCS jobs are dropped as before. */
export const selfhostPorts = (env: Record<string, unknown>, vcsSync?: QueueProducer) =>
	Layer.mergeAll(
		Layer.succeed(VcsSyncQueueProducer, vcsSync ?? droppingQueue("vcs-sync")),
		// All three upstream VCS lanes (webhook deltas, finished CI runs and jobs, the bulk backfill) share
		// the durable selfhost consumer (vcs-queue.ts); upstream gave CI its own queue in #3720.
		Layer.succeed(VcsBackfillQueueProducer, vcsSync ?? droppingQueue("vcs-backfill")),
		Layer.succeed(VcsCiQueueProducer, vcsSync ?? droppingQueue("vcs-ci")),
		// Repository secret scans run in Cloudflare's sandbox; self-host has no scanner to hand them to.
		Layer.succeed(RepoScanQueueProducer, droppingQueue("repo-scans")),
		Layer.succeed(PlanetScaleWebhookQueueProducer, droppingQueue("planetscale-webhooks")),
		// No AuditEventsQueueProducer: AuditLogService then writes each entry straight to the warehouse.
		Layer.succeed(CancellationReviewQueueProducer, droppingQueue("cancellation-reviews")),
		Layer.succeed(ShareLinkRateLimit, limiters.shareLink),
		Layer.succeed(ApiV2RateLimit, limiters.apiV2),
		Layer.succeed(CliAuthRateLimit, limiters.cliAuth),
		Layer.succeed(McpOAuthRateLimit, limiters.mcpOAuth),
		Layer.succeed(DataSourceProductionCallLimit, limiters.dataSourceProduction),
		Layer.succeed(DataSourceDevelopmentCallLimit, limiters.dataSourceDevelopment),
		Layer.succeed(DataSourceSqlQueryLimit, limiters.dataSourceSqlQuery),
		// `/mcp`'s per-credential limiter (PATCHES #29): the budget the Worker binding carries upstream.
		Layer.succeed(McpToolsRateLimit, limiters.mcpTools),
		Layer.succeed(ReplayBlobBucket, { getBytes: () => Effect.succeedNone }),
		// Keep the graph usable without silently accepting uploads into volatile storage.
		sourceMapBucketLayer({
			getBytes: () => Effect.succeedNone,
			put: sourceMapsUnavailable,
			delete: sourceMapsUnavailable,
			list: sourceMapsUnavailable,
		}),
		// PATCHES #9: status-page KV/R2 in Postgres (status-store.ts), served by status.ts; in-memory without a DB.
		statusPageStoreLayer(),
		Layer.succeed(EmailSender, Option.none()),
		Layer.succeed(SchemaApplyWorkflow, schemaApplyStarter),
		Layer.succeed(
			MapleDbConnection,
			Option.map(pgUrlOf(env), (connectionString) => {
				const u = new URL(connectionString)
				return {
					connectionString,
					attributes: {
						"db.namespace": Str.replace(u.pathname, /^\//, ""),
						"server.address": u.hostname,
						"server.port": Number(u.port || "5432"),
					},
				}
			}),
		),
		// AI chat lives in maple-ai's Durable Object, not deployed self-hosted: no ChatSessions, so callers take
		// their unbound path.
		envPorts(env),
	)
