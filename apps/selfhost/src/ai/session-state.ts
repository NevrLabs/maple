/**
 * The Durable Object's Effect view, over the Bun shim.
 *
 * `ChatSession.ts` reads its object through `Cloudflare.DurableObjectState`, and alchemy already
 * ships the adapter from a native state — `fromDurableObjectState`. The shim is that native shape,
 * so the session class runs unchanged and nothing here is a second implementation of storage.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import type { DurableObjectCtx } from "./do-shim"

export const durableObjectState = (ctx: DurableObjectCtx): Cloudflare.DurableObjectState["Service"] =>
	Cloudflare.fromDurableObjectState(ctx as never)
