import * as Cloudflare from "@alchemy.run/cloudflare"
import { resolveWorkerName, stageDeployment } from "@maple/infra/cloudflare"
import { Context, Effect, Layer } from "effect"
import type { ChatSessionRpc } from "@maple/domain/chat-session-stub"
import type { ChatSessionNamespace } from "./chat-sessions"

/** Worker-only half of the chat session port: the Durable Object class and the bindings that reach
 * it. Kept apart from `chat-sessions.ts` because this module imports alchemy, and anything that has
 * to bundle for Bun (the turn runner, self-host) can only import the pure half.
 */

/**
 * The Durable Object: one per `"<orgId>:<tabId>"`, SQLite-backed, hosted by maple-ai.
 *
 * `transferredFrom` names apps/api, which hosted this class until the agent surfaces moved to
 * maple-ai. Alchemy turns that into a data-preserving `transferred_classes` migration, so live
 * transcripts follow the class rather than being stranded in a namespace nothing binds any more.
 * Without it the api's own deploy fails with `DurableObjectTransferRequired`, because dropping a
 * locally hosted class while keeping a cross-script reference to it is exactly the shape that
 * silently destroys a namespace, and alchemy refuses it before any upload.
 *
 * It is inert once every stage has transferred (a fresh stage creates the class outright), so it
 * stays rather than being cleaned up later and breaking whichever stage lagged behind. A
 * cross-script binding (`from`) ignores it.
 */
export class ChatSessionObject extends Cloudflare.DurableObject<ChatSessionObject, ChatSessionRpc<unknown>>()(
	"ChatSession",
	{ transferredFrom: "api" },
) {}


/**
 * maple-ai's script name, which the cross-script binding names at plan time. `resolveWorkerName`
 * rather than the ai Worker's output on purpose: consuming the output would make the binder's
 * deploy wait on ai's, and a reference-only binding needs no such ordering. Unread in the isolate,
 * where the binding is already on the env.
 */
const aiScriptName = Effect.gen(function* () {
	if (globalThis.__ALCHEMY_RUNTIME__) return ""
	const { stage, region } = yield* stageDeployment
	return resolveWorkerName("ai", stage, region)
})

/** Bind maple-ai's `ChatSession` from a Worker's init. */
export const bindChatSessions = Effect.flatMap(aiScriptName, (scriptName) =>
	ChatSessionObject.from(scriptName),
)

/**
 * The namespace a Worker bound, for a Durable Object activation of its own to yield (an alchemy
 * class is not a Context tag, so a bound client reaches an activation through this one).
 */
export class BoundChatSessions extends Context.Service<BoundChatSessions, ChatSessionNamespace>()(
	"@maple/backend/platform/BoundChatSessions",
) {
	static readonly layer = Layer.effect(this, bindChatSessions)
}
