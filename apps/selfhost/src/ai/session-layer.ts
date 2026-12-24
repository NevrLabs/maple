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
import { ChatSessions } from "@maple/backend-platform/bindings"
import { chatSessionClient, type ChatSessionRpc } from "@maple/domain/chat-session-stub"
import { Array as Arr, Effect, Layer, Number as Num, Option } from "effect"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { ChatSessionError, makeChatSessionActivation } from "../../../ai/src/chat/ChatSession"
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
const migrationsDir = Option.getOrUndefined(
	Arr.findFirst(
		[
			fileURLToPath(new URL("./ai-migrations", import.meta.url)),
			fileURLToPath(new URL("../../../ai/migrations/chat-session", import.meta.url)),
		],
		(candidate) => existsSync(candidate),
	),
)
if (migrationsDir === undefined) throw new Error("chat session migrations not found beside the bundle")

const buildSession = (options: ChatSessionsOptions, ctx: ReturnType<typeof openSessionCtx>) =>
	Effect.runPromise(
		Effect.gen(function* () {
			ctx.migrate("PRAGMA journal_mode = WAL")
			// Two phases: the outer resolves state/env/clients, the inner migrates and builds.
			const phase = yield* makeChatSessionActivation(
				Effect.succeed({
					apply: () =>
						Effect.sync(() => {
							for (const file of readdirSync(migrationsDir).sort()) {
								ctx.migrate(readFileSync(join(migrationsDir, file), "utf8"))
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
			// ponytail: one process owns the volume. Use native DO ownership for multiple writers.
			// A cold activation has no live runner, even if its stored claim is recent.
			yield* rpc.alarm()
			return rpc
		}),
	)

/** Calls, turns and SSE pumps share a handle until the last user finishes. */
const activate = (options: ChatSessionsOptions, sessionId: string, remove: () => void) => {
	let users = 0
	const release = () => {
		users = Num.decrement(users)
		if (users !== 0) return
		remove()
		ctx.close()
	}
	const waitUntil = (work: Promise<unknown>) => {
		users = Num.increment(users)
		void work.then(release, release)
	}
	const ctx = openSessionCtx({
		dir: options.dir,
		sessionId,
		waitUntil,
		onAlarm: () => waitUntil(ready.then((rpc) => Effect.runPromise(rpc.alarm()))),
	})
	const ready = buildSession(options, ctx)
	waitUntil(ready)
	return {
		ready,
		retain: () => {
			users = Num.increment(users)
		},
		release,
	}
}

const activationError = (cause: unknown) =>
	new ChatSessionError({ message: "Could not open chat session", cause })

/** Share activations even when the API and the chat router build in different scopes. */
export const chatSessionsLayer = (options: ChatSessionsOptions) => {
	const active = new Map<string, ReturnType<typeof activate>>()
	const acquire = (sessionId: string) =>
		Effect.try({
			catch: activationError,
			try: () => {
				let entry = active.get(sessionId)
				if (entry === undefined) {
					entry = activate(options, sessionId, () => active.delete(sessionId))
					active.set(sessionId, entry)
				}
				entry.retain()
				return entry
			},
		})
	const session = (sessionId: string) => {
		const call = (method: keyof ChatSessionRpc, args: ReadonlyArray<unknown>) =>
			Effect.acquireUseRelease(
				acquire(sessionId),
				({ ready }) =>
					Effect.gen(function* () {
						const rpc = yield* Effect.tryPromise({ try: () => ready, catch: activationError })
						// SAFETY: chatSessionClient forwards each method's matching argument tuple.
						const invoke = rpc[method] as (
							...params: ReadonlyArray<unknown>
						) => Effect.Effect<unknown>
						return yield* invoke(...args)
					}),
				({ release }) => Effect.sync(release),
			)
		return chatSessionClient(
			new Proxy({} as ChatSessionRpc<unknown>, {
				get:
					(_target, method) =>
					(...args: ReadonlyArray<unknown>) =>
						call(method as keyof ChatSessionRpc, args),
			}),
		)
	}
	return Layer.succeed(ChatSessions, { session })
}

/**
 * The layer with no model clients: sessions that only read SQLite, for tests and health paths.
 * SAFETY: those sessions never call a client, so an empty object stands in for the bound clients.
 */
export const chatSessionsWithoutClients = (dir: string, env: Record<string, unknown> = {}) =>
	chatSessionsLayer({
		dir,
		env,
		clients: Layer.succeed(BoundAiClients, {} as unknown as BoundAiClients["Service"]),
	})
