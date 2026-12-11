/**
 * `cloudflare:workers` for a host that has no Workers runtime.
 *
 * The self-host api never constructs these: it runs the chat session over the SQLite shim, and the
 * Durable Object class reached through `@alchemy.run/cloudflare` only needs the base classes to
 * exist so its module graph can load. Bundling for Bun aliases the specifier here.
 */
export class DurableObject {
	constructor(
		public readonly ctx: unknown,
		public readonly env: unknown,
	) {}
}

export class WorkerEntrypoint {
	constructor(
		public readonly ctx: unknown,
		public readonly env: unknown,
	) {}
}

export class RpcTarget {}
export class WorkflowEntrypoint {}
export const env = {}
