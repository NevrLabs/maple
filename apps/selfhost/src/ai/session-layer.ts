/**
 * `ChatSessions`, answered in this process.
 *
 * The api's investigation path asks the port for a session by id and calls it. On Cloudflare that
 * id routes to a Durable Object; here it routes to a `ChatSession` built over the SQLite shim, which
 * is the same class and the same activation — alchemy's `fromDurableObjectState` accepts the shim as
 * a state, so nothing in `apps/ai` changes.
 *
 * The port's `session(id)` is synchronous and the build is an Effect, so each method resolves the
 * instance on first call; a session that is never touched is never built.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import { ChatSessions } from "@maple/backend/platform/bindings"
import { chatSessionClient, type ChatSessionClient } from "@maple/domain/chat-session-stub"
import { Effect, Layer, Option } from "effect"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { makeChatSessionActivation } from "../../../ai/src/chat/ChatSession"
import { WorkersAiGateway } from "../../../../packages/ai-platform/src/WorkersAiHttpClient"
import { BoundAiClients } from "../../../ai/src/worker/bindings"
import { openSessionCtx } from "./do-shim"
import { durableObjectState } from "./session-state"

export interface ChatSessionsOptions {
	/** Where each session's SQLite file lives. One file per session id. */
	readonly dir: string
	readonly env: Record<string, unknown>
	readonly clients: Layer.Layer<BoundAiClients>
}

/**
 * The session's own schema, applied to the shim's SQLite. Two places, because this file runs both
 * from source (`apps/ai/migrations/chat-session`) and from the bundle, where the image copies the
 * files beside `api.js` as `ai-migrations`. A missing directory is named, not guessed around.
 */
const migrationsDir = [
	fileURLToPath(new URL("./ai-migrations", import.meta.url)),
	fileURLToPath(new URL("../../../ai/migrations/chat-session", import.meta.url)),
].find((candidate) => existsSync(candidate))
if (migrationsDir === undefined) throw new Error("chat session migrations not found beside the bundle")

const buildSession = (options: ChatSessionsOptions, sessionId: string) =>
	Effect.runPromise(
		Effect.gen(function* () {
			const ctx = openSessionCtx({ dir: options.dir, sessionId, onAlarm: () => {} })
			// Two phases: the outer resolves state/env/clients, the inner migrates and builds.
			const phase = yield* makeChatSessionActivation(
				Effect.succeed({
					apply: () =>
						Effect.sync(() => {
							for (const file of readdirSync(migrationsDir).sort()) {
								ctx.storage.sql.exec(readFileSync(join(migrationsDir, file), "utf8"))
							}
						}),
				}),
			).pipe(
				Effect.provide([
					Layer.succeed(Cloudflare.DurableObjectState, durableObjectState(ctx)),
					Layer.succeed(Cloudflare.WorkerEnvironment, options.env as never),
					Layer.succeed(WorkersAiGateway, Option.none()),
					options.clients,
				]),
			)
			const rpc = yield* phase
			return chatSessionClient(rpc)
		}),
	)

const lazyClient = (resolve: () => Promise<ChatSessionClient>): ChatSessionClient =>
	new Proxy({} as ChatSessionClient, {
		get: (_target, method) => (...args: ReadonlyArray<unknown>) =>
			Effect.flatMap(Effect.promise(resolve), (client) =>
				(client[method as keyof ChatSessionClient] as (...a: ReadonlyArray<unknown>) => Effect.Effect<unknown, unknown>)(
					...args,
				),
			),
	})

export const chatSessionsLayer = (options: ChatSessionsOptions) =>
	Layer.effect(
		ChatSessions,
		Effect.sync(() => {
			const built = new Map<string, Promise<ChatSessionClient>>()
			return {
				session: (sessionId: string) => {
					const existing = built.get(sessionId)
					if (existing !== undefined) return lazyClient(() => existing)
					const started = buildSession(options, sessionId)
					built.set(sessionId, started)
					// A failed build must not latch: the next call rebuilds.
					started.catch(() => built.delete(sessionId))
					return lazyClient(() => started)
				},
			}
		}),
	)

/** The layer with no model clients: sessions that only read SQLite, for tests and health paths. */
export const chatSessionsWithoutClients = (dir: string, env: Record<string, unknown> = {}) =>
	chatSessionsLayer({
		dir,
		env,
		clients: Layer.succeed(BoundAiClients, {} as unknown as BoundAiClients["Service"]),
	})
