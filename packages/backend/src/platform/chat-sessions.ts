/**
 * The `ChatSessions` port over the `ChatSession` Durable Object namespace: the half with no alchemy
 * in it, so a host that has to bundle for Bun (the turn runner, the self-host stack) can import it.
 * The class itself and the bindings that reach it live in `./chat-sessions-worker`.
 */
import { chatSessionClient, type ChatSessionRpc } from "@maple/domain/chat-session-stub"
import { workerEnvLayer } from "@maple/infra/worker-runtime"
import { Config, Context, Effect, Layer, Option } from "effect"
import { ChatSessions } from "./bindings"

/** The namespace client alchemy hands out, as far as the port reads it. */
export interface ChatSessionNamespace {
	/** alchemy decodes a remote failure as `unknown`; `chatSessionClient` maps it to `ChatSessionCallError`. */
	readonly getByName: (name: string) => ChatSessionRpc<unknown>
	readonly jurisdiction: (jurisdiction: "eu") => ChatSessionNamespace
}


/**
 * The port over a namespace client. On the EU instance (`MAPLE_REGION=eu`, which the stack derives
 * and the environment cannot override) ids are minted through the `eu` jurisdiction, so a
 * session's transcript is stored only in EU data centres. Jurisdiction is a property of the id, so
 * it is applied where ids are minted, not on the binding. The region resolves through the env's
 * `ConfigProvider`.
 */
export const layerChatSessions = (namespace: ChatSessionNamespace, env: Record<string, unknown>) =>
	Layer.effect(
		ChatSessions,
		Effect.gen(function* () {
			const region = yield* Config.option(Config.String("MAPLE_REGION"))
			const addressed = Option.contains(region, "eu") ? namespace.jurisdiction("eu") : namespace
			return { session: (sessionId: string) => chatSessionClient(addressed.getByName(sessionId)) }
			// oxlint-disable-next-line maple/no-effect-or-die -- an unreadable MAPLE_REGION is a misconfigured Worker
		}).pipe(Effect.orDie),
	).pipe(Layer.provide(workerEnvLayer(env)))

/** The port where a namespace was handed over, nothing where it was not: services read it through `serviceOption`. */
export const chatSessionsLayerIfBound = (
	namespace: ChatSessionNamespace | undefined,
	env: Record<string, unknown>,
) => (namespace === undefined ? Layer.empty : layerChatSessions(namespace, env))
