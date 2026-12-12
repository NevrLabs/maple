/**
 * `ChatSessions`, answered in this process.
 *
 * The api's investigation path asks the port for a session by id and calls it. On Cloudflare that
 * id routes to a Durable Object; here it routes to a `ChatSession` built over the SQLite shim, which
 * is the same class and the same activation — alchemy's `fromDurableObjectState` accepts the shim as
 * a state, so nothing in `apps/ai` changes.
 *
 * Three views over one build, because three consumers need a different shape: the port (`session`,
 * a client over the rpc), the AI worker's own routes (`ChatSessionNamespace`, the raw rpc), and
 * both sharing one instance per id. The port's `session(id)` is synchronous and the build is an
 * Effect, so each method resolves the instance on first call; a session nobody touches is a file
 * that never opens.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import { ChatSessions } from "@maple/backend/platform/bindings"
import { type ChatSessionNamespace } from "@maple/backend/platform/chat-sessions"
import { chatSessionClient, type ChatSessionClient, type ChatSessionRpc } from "@maple/domain/chat-session-stub"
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
			return yield* phase
		}),
	)

/** One build per id, shared by every view; a failed build is dropped so the next call retries. */
const instances = (options: ChatSessionsOptions) => {
	const built = new Map<string, Promise<ChatSessionRpc<unknown>>>()
	return (sessionId: string) => {
		const existing = built.get(sessionId)
		if (existing !== undefined) return existing
		const started = buildSession(options, sessionId)
		built.set(sessionId, started)
		started.catch(() => built.delete(sessionId))
		return started
	}
}

/** The rpc, resolving on first call: whose methods are Effects, as `chatSessionClient` reads them. */
const lazyRpc = (resolve: () => Promise<ChatSessionRpc<unknown>>): ChatSessionRpc<unknown> =>
	new Proxy({} as ChatSessionRpc<unknown>, {
		get: (_target, method) => (...args: ReadonlyArray<unknown>) =>
			Effect.flatMap(Effect.promise(resolve), (rpc) =>
				(rpc[method as keyof ChatSessionRpc<unknown>] as (...a: ReadonlyArray<unknown>) => Effect.Effect<unknown, unknown>)(
					...args,
				),
			),
	})

/** The AI worker's view: ids to rpcs, jurisdiction ignored (one process, one store). */
export const chatSessionsNamespace = (options: ChatSessionsOptions): ChatSessionNamespace => {
	const rpcFor = instances(options)
	const namespace: ChatSessionNamespace = {
		getByName: (sessionId: string) => lazyRpc(() => rpcFor(sessionId)),
		jurisdiction: () => namespace,
	}
	return namespace
}

/** The port api's own graph reads. */
export const chatSessionsLayer = (options: ChatSessionsOptions) =>
	Layer.effect(
		ChatSessions,
		Effect.sync(() => {
			const rpcFor = instances(options)
			return { session: (sessionId: string) => chatSessionClient(lazyRpc(() => rpcFor(sessionId))) }
		}),
	)

/** The layer with no model clients: sessions that only read SQLite, for tests and health paths. */
export const chatSessionsWithoutClients = (dir: string, env: Record<string, unknown> = {}) =>
	chatSessionsLayer({
		dir,
		env,
		clients: Layer.succeed(BoundAiClients, {} as unknown as BoundAiClients["Service"]),
	})
