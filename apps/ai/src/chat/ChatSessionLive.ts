/**
 * The activation as the layer `maple-ai`'s init provides.
 *
 * Apart from `./ChatSession` because it is the one place that touches the Durable Object class:
 * importing it drags alchemy's Worker-only half (`@maple/backend/platform/chat-sessions-worker`)
 * into the module graph, and a host that bundles for Bun — the self-host api, running the session
 * over a SQLite shim — must not pull `cloudflare:workers` in with it.
 */
import { ChatSessionObject } from "@maple/backend/platform/chat-sessions-worker"
import { WorkersAiGateway } from "@maple/ai-platform/workers-ai-http-client"
import type * as Cloudflare from "@alchemy.run/cloudflare"
import { type FileSystem, type Path, Layer } from "effect"
import { BoundAiClients } from "../worker/bindings"
import { activateChatSession } from "./ChatSession"

/** The activation, as the layer the host Worker provides. */
// The activation's requirements are named rather than inferred: `.make` discharges
// `DurableObjectServices` (all but the gateway) through its own `Exclude`, while inference would widen
// them into the layer's requirements and surface them all the way up in `alchemy.run.ts`.
export const ChatSessionLive = ChatSessionObject.make<
	| Cloudflare.DurableObjectState
	| Cloudflare.WorkerEnvironment
	| Cloudflare.Worker
	| WorkersAiGateway
	| BoundAiClients
	| FileSystem.FileSystem
	| Path.Path
	// The same layer value the init's bindings hold, so the clients are bound once.
>(activateChatSession).pipe(Layer.provide(BoundAiClients.layer))
