/**
 * `ChatSessions`, answered in this process.
 *
 * The api's investigation path asks the port for a session by id and calls it. On Cloudflare that
 * id routes to a Durable Object; here it routes to a `ChatSession` built over the SQLite shim, which
 * is the same class and the same activation — alchemy's `fromDurableObjectState` accepts the shim as
 * a state, so nothing in `apps/ai` changes.
 *
 * The shared layer holds one activation per id. Open its SQLite file only on first use.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import { ChatSessions } from "@maple/backend/platform/bindings"
import { chatSessionClient, type ChatSessionRpc } from "@maple/domain/chat-session-stub"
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
	/**
	 * How many session handles may be open at once; the oldest idle one is closed past this.
	 * # ponytail: a fixed ceiling, not an LRU cache with metrics — raise it if a busy
	 * self-host instance thrashes, the eviction itself is already the hard part.
	 */
	readonly maxOpenSessions?: number
}

/** Cap on open session handles, so a reader cannot grow them without limit. */
const DEFAULT_MAX_OPEN_SESSIONS = 64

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
			return { rpc, close: () => ctx.close() }
		}),
	)

/** A built session and the hook that releases its SQLite handle. */
interface BuiltSession {
	readonly rpc: ChatSessionRpc
	readonly close: () => void
}

/**
 * One build per id, shared by every view; a failed build is dropped so the next call retries.
 * Insertion order is recency — every touch reinserts — so once the bound is met, the first
 * entry is the least recently used. Eviction asks the session whether a turn is still running:
 * its writes go through the captured handle, and closing that under a live turn would fail the
 * conversation. A running session is re-pinned and asked again on the next build. If every open
 * session is mid-turn the bound is exceeded by exactly those handles; turns end on their own
 * idle window, so that ceiling is the number of concurrently live conversations.
 */
const instances = (options: ChatSessionsOptions) => {
	const maxOpenSessions = options.maxOpenSessions ?? DEFAULT_MAX_OPEN_SESSIONS
	/** The holder is replaced on every touch, so a queued eviction skips what is in use again. */
	const built = new Map<string, { readonly started: Promise<BuiltSession> }>()
	const evictColdest = () => {
		for (const [id, entry] of built) {
			if (built.size <= maxOpenSessions) return
			void entry.started
				.then(async (builtSession) => {
					// Re-checked inside: another eviction may already be enough, and a touch
					// since this pass queued replaced the holder — that session is in use.
					if (built.get(id) !== entry || built.size <= maxOpenSessions) return
					const running = await Effect.runPromiseExit(builtSession.rpc.running()).then(
						(exit) => (exit._tag === "Success" ? exit.value : true),
					).catch(() => true)
					if (built.get(id) !== entry || built.size <= maxOpenSessions) return
					if (running) {
						built.delete(id)
						built.set(id, entry)
						return
					}
					built.delete(id)
					builtSession.close()
				})
				.catch(() => {})
		}
	}
	return (sessionId: string): Promise<ChatSessionRpc> => {
		const entry = built.get(sessionId)
		if (entry !== undefined) {
			const touched = { started: entry.started }
			built.delete(sessionId)
			built.set(sessionId, touched)
			return entry.started.then((builtSession) => builtSession.rpc)
		}
		const started = buildSession(options, sessionId)
		const fresh = { started }
		built.set(sessionId, fresh)
		started.catch(() => {
			if (built.get(sessionId) === fresh) built.delete(sessionId)
		})
		evictColdest()
		return started.then((builtSession) => builtSession.rpc)
	}
}

/** The rpc, resolving on first call: whose methods are Effects, as `chatSessionClient` reads them. */
const lazyRpc = (resolve: () => Promise<ChatSessionRpc>): ChatSessionRpc =>
	new Proxy({} as ChatSessionRpc, {
		get: (_target, method) => (...args: ReadonlyArray<unknown>) =>
			Effect.flatMap(Effect.promise(resolve), (rpc) =>
				(rpc[method as keyof ChatSessionRpc<unknown>] as (...a: ReadonlyArray<unknown>) => Effect.Effect<unknown, unknown>)(
					...args,
				),
			),
	})

/** Build once, even when the API and the chat router build their layers in different scopes. */
export const chatSessionsLayer = (options: ChatSessionsOptions) => {
	const rpcFor = instances(options)
	return Layer.succeed(ChatSessions, {
		session: (sessionId: string) => chatSessionClient(lazyRpc(() => rpcFor(sessionId))),
	})
}

/** The layer with no model clients: sessions that only read SQLite, for tests and health paths. */
export const chatSessionsWithoutClients = (
	dir: string,
	env: Record<string, unknown> = {},
	options: { readonly maxOpenSessions?: number } = {},
) =>
	chatSessionsLayer({
		dir,
		env,
		...options,
		clients: Layer.succeed(BoundAiClients, {} as unknown as BoundAiClients["Service"]),
	})
