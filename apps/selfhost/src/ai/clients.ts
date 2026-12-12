/**
 * The AI worker's bound clients, for a process that has no Cloudflare bindings.
 *
 * `BoundAiClients` is what the chat session reads off the object: four rate limiters keyed by
 * credential or data source, and the audit queue. Self-host rate limits count in memory — one
 * process, one budget — and audit events are written nowhere because nothing here consumes the
 * audit queue; the api's own audit path is what this deployment records.
 */
import { BoundAiClients } from "../../../ai/src/worker/bindings"
import { MCP_TOOLS_RATE_LIMIT_PERIOD_SECONDS, MCP_TOOLS_RATE_LIMIT_REQUESTS } from "@maple/backend/services/auth/McpToolRateLimiter"
import {
	DATA_SOURCE_CALL_LIMITS,
	DATA_SOURCE_SQL_QUERY_LIMIT,
} from "@maple/backend/services/data-sources/DataSourceCallBudgetLive"
import { Effect, Layer } from "effect"

/** One limiter, as a Cloudflare rate-limit client: `limit({ key })` answers a discharge. */
const memoryClient = (limit: number, periodSeconds: number) => {
	const windows = new Map<string, { start: number; count: number }>()
	const periodMs = periodSeconds * 1000
	return {
		limit: ({ key }: { readonly key: string }) =>
			Effect.sync(() => {
				const now = Date.now()
				const current = windows.get(key)
				const window = current === undefined || now - current.start >= periodMs ? { start: now, count: 0 } : current
				window.count += 1
				windows.set(key, window)
				return { success: window.count <= limit }
			}),
	}
}

const noAuditQueue = {
	// ponytail: nothing in the self-host stack consumes the audit queue, so the batch is dropped.
	// Write it to Postgres if an audit reader ever lands here (the api's own audit path already runs).
	sendBatch: (_messages: ReadonlyArray<unknown>) => Effect.succeed(undefined),
}

/** The clients as a value: the AI worker's graph takes them where no tag is built. */
export const selfhostAiClientValues = (): BoundAiClients["Service"] => ({
		mcpToolsRateLimit: memoryClient(MCP_TOOLS_RATE_LIMIT_REQUESTS, MCP_TOOLS_RATE_LIMIT_PERIOD_SECONDS),
		dataSourceProductionCallLimit: memoryClient(
			DATA_SOURCE_CALL_LIMITS.production.limit,
			DATA_SOURCE_CALL_LIMITS.production.period,
		),
		dataSourceDevelopmentCallLimit: memoryClient(
			DATA_SOURCE_CALL_LIMITS.development.limit,
			DATA_SOURCE_CALL_LIMITS.development.period,
		),
	dataSourceSqlQueryLimit: memoryClient(DATA_SOURCE_SQL_QUERY_LIMIT.limit, DATA_SOURCE_SQL_QUERY_LIMIT.period),
	auditEvents: noAuditQueue,
}) as unknown as BoundAiClients["Service"]

export const selfhostAiClients = (): Layer.Layer<BoundAiClients> =>
	Layer.succeed(BoundAiClients, selfhostAiClientValues())
