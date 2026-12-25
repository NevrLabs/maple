/**
 * NevrLabs selfhost: the VCS sync queue (GitHub commit backfill + webhook deltas) without Cloudflare Queues.
 *
 * Upstream's producer port (`VcsSyncQueueProducer`) writes rows into Postgres `selfhost_vcs_queue`; a loop in the
 * (single-replica) api process claims due rows, runs upstream's unmodified consumer (`processBatch` from
 * apps/api/src/vcs-sync-runtime.ts) over them and applies its per-message decisions: ack = delete, retry = make
 * visible again after the requested delay (or a backoff). A claim is a lease: a process that dies mid-batch leaves
 * its rows to be re-claimed when the lease runs out, exactly like an unacked queue message. Also fires upstream's
 * 12 h scheduled sync (the Worker cron `0 *\/12 * * *`).
 *
 * Fork-only file (PATCHES #6). Upstream files are not edited.
 */
import {
	Array as Arr,
	Clock,
	Console,
	DateTime,
	Effect,
	Layer,
	Number as Num,
	Schema,
	String as Str,
} from "effect"
import { QueueSendError, type QueueProducer } from "@maple/backend-platform/bindings"
import type { WorkerEnvironment } from "@maple/infra/worker-runtime"
import type { selfhostPorts } from "./ports"

export const LEASE_SECONDS = 300
export const BATCH_SIZE = 10
const TWELVE_HOURS_MS = 43_200_000
/** Redelivery backoff when the consumer asks for a retry without a delay: 10 s, 40 s, 90 s, ... capped at 15 min. */
export const backoffSeconds = (attempts: number) => Num.min(900, Num.multiply(10, Num.multiply(attempts, attempts)))

export type QueuedRow = Readonly<{ id: string; body: unknown; attempts: number }>

export type QueueStore = Readonly<{
	ensureSchema: () => Promise<void>
	enqueue: (items: ReadonlyArray<{ body: unknown; delaySeconds?: number | undefined }>) => Promise<void>
	/** Due rows, leased for LEASE_SECONDS, attempts already incremented (this delivery's number). */
	claim: (limit: number) => Promise<ReadonlyArray<QueuedRow>>
	ack: (id: string) => Promise<void>
	retry: (id: string, delaySeconds: number) => Promise<void>
	depth: () => Promise<{ due: number; total: number }>
}>

/** A body as jsonb text. Both directions throw, so a bad body fails its enqueue or claim. */
const JsonText = Schema.fromJsonString(Schema.Unknown)
const encodeBody = Schema.encodeSync(JsonText)
const decodeBody = Schema.decodeSync(JsonText)

export const pgQueueStore = (url: string): QueueStore => {
	const db = new Bun.SQL(url, { max: 2, idleTimeout: 30 })
	return {
		ensureSchema: async () => {
			await db`CREATE TABLE IF NOT EXISTS selfhost_vcs_queue (
				id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
				body jsonb NOT NULL,
				attempts integer NOT NULL DEFAULT 0,
				visible_at timestamptz NOT NULL DEFAULT now(),
				created_at timestamptz NOT NULL DEFAULT now()
			)`
			await db`CREATE INDEX IF NOT EXISTS selfhost_vcs_queue_visible_idx ON selfhost_vcs_queue (visible_at)`
		},
		enqueue: async (items) => {
			for (const item of items) {
				const delay = Num.ReducerMax.combine(0, Math.floor(item.delaySeconds ?? 0))
				await db`INSERT INTO selfhost_vcs_queue (body, visible_at)
					VALUES (${encodeBody(item.body)}::jsonb, now() + make_interval(secs => ${delay}))`
			}
		},
		claim: async (limit) =>
			Arr.map(
				(await db`UPDATE selfhost_vcs_queue SET attempts = attempts + 1,
						visible_at = now() + make_interval(secs => ${LEASE_SECONDS})
					WHERE id IN (SELECT id FROM selfhost_vcs_queue WHERE visible_at <= now()
						ORDER BY visible_at LIMIT ${limit} FOR UPDATE SKIP LOCKED)
					RETURNING id::text AS id, body, attempts`) as Array<{ id: string; body: unknown; attempts: number }>,
				(r) => ({ id: r.id, body: typeof r.body === "string" ? decodeBody(r.body) : r.body, attempts: r.attempts }),
			),
		ack: async (id) => {
			await db`DELETE FROM selfhost_vcs_queue WHERE id = ${id}::uuid`
		},
		retry: async (id, delaySeconds) => {
			await db`UPDATE selfhost_vcs_queue SET visible_at = now() + make_interval(secs => ${delaySeconds}) WHERE id = ${id}::uuid`
		},
		depth: async () => {
			const [r] = (await db`SELECT count(*) FILTER (WHERE visible_at <= now())::int AS due, count(*)::int AS total
				FROM selfhost_vcs_queue`) as Array<{ due: number; total: number }>
			return { due: r?.due ?? 0, total: r?.total ?? 0 }
		},
	}
}

/** In-memory store with the same semantics, for tests. `clock` is seconds. */
export const memoryQueueStore = (clock: () => number = () => Num.divideUnsafe(DateTime.nowUnsafe().epochMilliseconds, 1000)) => {
	const rows = new Map<string, { body: unknown; attempts: number; visibleAt: number; seq: number }>()
	let seq = 0
	const store: QueueStore = {
		ensureSchema: async () => {},
		enqueue: async (items) => {
			for (const item of items) {
				seq = Num.increment(seq)
				rows.set(`m${seq}`, { body: item.body, attempts: 0, visibleAt: Num.sum(clock(), item.delaySeconds ?? 0), seq })
			}
		},
		claim: async (limit) => {
			const now = clock()
			const due = Arr.filter([...rows.entries()], ([, r]) => r.visibleAt <= now).sort((a, b) =>
				a[1].visibleAt === b[1].visibleAt ? Num.subtract(a[1].seq, b[1].seq) : Num.subtract(a[1].visibleAt, b[1].visibleAt),
			)
			return Arr.map(due.slice(0, limit), ([id, r]) => {
				r.attempts = Num.increment(r.attempts)
				r.visibleAt = Num.sum(now, LEASE_SECONDS)
				return { id, body: r.body, attempts: r.attempts }
			})
		},
		ack: async (id) => void rows.delete(id),
		retry: async (id, delay) => {
			const r = rows.get(id)
			if (r) r.visibleAt = Num.sum(clock(), delay)
		},
		depth: async () => ({ due: Arr.filter([...rows.values()], (r) => r.visibleAt <= clock()).length, total: rows.size }),
	}
	return Object.assign(store, { rows })
}

/** The producer port upstream's VcsSyncQueue service sends through. */
export const storeProducer = (store: QueueStore): QueueProducer => ({
	sendBatch: (messages) =>
		Effect.tryPromise({
			try: () => store.enqueue(messages),
			catch: (cause) => new QueueSendError({ message: "selfhost: vcs-sync enqueue failed", cause }),
		}),
})

/** A claimed row as the Cloudflare `Message` upstream's consumer expects; its decision is recorded, then applied. */
type Decision = { kind: "ack" } | { kind: "retry"; delaySeconds: number | undefined }
export const asMessage = (row: QueuedRow, decisions: Map<string, Decision>) => ({
	id: row.id,
	timestamp: DateTime.toDateUtc(DateTime.nowUnsafe()),
	body: row.body,
	attempts: row.attempts,
	ack: () => void decisions.set(row.id, { kind: "ack" }),
	retry: (options?: { delaySeconds?: number }) => {
		if (decisions.get(row.id)?.kind !== "ack") decisions.set(row.id, { kind: "retry", delaySeconds: options?.delaySeconds })
	},
})

/**
 * One claim → process → settle cycle. `process` gets Cloudflare-shaped messages; a message it neither acked nor
 * retried (or a batch that threw) is retried with backoff. Returns how many rows it handled.
 */
export const runOnce = async (
	store: QueueStore,
	process: (messages: ReadonlyArray<ReturnType<typeof asMessage>>) => Promise<void>,
	log: (line: string) => void = () => {},
): Promise<number> => {
	const rows = await store.claim(BATCH_SIZE)
	if (rows.length === 0) return 0
	const decisions = new Map<string, Decision>()
	// The async wrapper turns a synchronous throw from `process` into the same rejection.
	await (async () => process(Arr.map(rows, (row) => asMessage(row, decisions))))().catch((error: unknown) => {
		log(`[vcs-queue] batch of ${rows.length} failed: ${Str.slice(String(error), 0, 300)}`)
	})
	let acked = 0
	for (const row of rows) {
		const d = decisions.get(row.id)
		if (d?.kind === "ack") {
			await store.ack(row.id)
			acked = Num.increment(acked)
		} else await store.retry(row.id, d?.delaySeconds ?? backoffSeconds(row.attempts))
	}
	log(`[vcs-queue] batch ${rows.length}: acked=${acked} retried=${Num.subtract(rows.length, acked)}`)
	return rows.length
}

/** Starts the consumer loop (+ the 12 h scheduled sync). Single replica by design, like alerting. */
export const startVcsQueue = (opts: {
	store: QueueStore
	ports: ReturnType<typeof selfhostPorts>
	env: Record<string, unknown>
	workerEnv: Layer.Layer<WorkerEnvironment>
	log?: (line: string) => void
	pollMs?: number
}) => {
	const log = opts.log ?? ((line: string) => Effect.runSync(Console.log(line)))
	const runtime = import("../../api/src/vcs-sync-runtime")
	const caches = import("@maple/backend-vcs/vcs-sync-isolate-caches").then((m) =>
		Effect.runPromise(m.makeVcsSyncIsolateCaches),
	)
	const events = import("../../api/src/worker/events")

	const process = async (messages: ReadonlyArray<ReturnType<typeof asMessage>>) => {
		const [vcs, cacheLayer, { runEvent }] = await Promise.all([runtime, caches, events])
		// oxlint-disable-next-line effecttsgo/any-unknown-in-error-context -- upstream's layer reads as any from this app: it is built on `@/runtime/config`, which only apps/api's tsconfig resolves.
		const layer = vcs.VcsSyncLive.pipe(
			Layer.provide(cacheLayer),
			Layer.provideMerge(vcs.vcsSyncTelemetry),
			Layer.provideMerge(opts.ports),
			Layer.provideMerge(opts.workerEnv),
		)
		// oxlint-disable-next-line typescript/no-explicit-any, typescript/no-unsafe-argument, effecttsgo/any-unknown-in-error-context -- the layer's channels are upstream's any, see above.
		await Effect.runPromise(runEvent(vcs.processBatch({ messages }), layer as any))
	}

	let busy = false
	const tick = async () => {
		if (busy) return
		busy = true
		// Drain: keep going while full batches come back.
		const drain = async () => {
			while ((await runOnce(opts.store, process, log)) === BATCH_SIZE) {}
		}
		await drain()
			.catch((error: unknown) => log(`[vcs-queue] tick failed: ${Str.slice(String(error), 0, 300)}`))
			.finally(() => {
				busy = false
			})
	}
	// Fires on the interval without waiting for the tick; `busy` drops the overlap.
	Effect.runFork(Effect.sync(() => void tick()).pipe(Effect.delay(opts.pollMs ?? 2_000), Effect.forever))

	const runScheduled = async () => {
		const [vcs, { runEvent }] = await Promise.all([runtime, events])
		// oxlint-disable-next-line effecttsgo/any-unknown-in-error-context -- upstream's layer reads as any from this app: it is built on `@/runtime/config`, which only apps/api's tsconfig resolves.
		const layer = vcs.VcsScheduledLive.pipe(
			Layer.provideMerge(vcs.vcsSyncTelemetry),
			Layer.provideMerge(opts.ports),
			Layer.provideMerge(opts.workerEnv),
		)
		// oxlint-disable-next-line typescript/no-explicit-any, typescript/no-unsafe-argument, effecttsgo/any-unknown-in-error-context -- the layer's channels are upstream's any, see above.
		await Effect.runPromise(runEvent(vcs.runScheduledSync, layer as any))
		log("[vcs-queue] scheduled sync tick done")
	}
	const scheduled = () =>
		runScheduled().catch((error: unknown) => log(`[vcs-queue] scheduled sync failed: ${Str.slice(String(error), 0, 300)}`))
	// Upstream cron `0 */12 * * *` (UTC): epoch time is a whole number of 12 h periods at each fire.
	const untilNext12h = Effect.flatMap(Clock.currentTimeMillis, (now) =>
		Effect.sleep(Num.subtract(TWELVE_HOURS_MS, Num.remainder(now, TWELVE_HOURS_MS))),
	)
	Effect.runFork(untilNext12h.pipe(Effect.andThen(Effect.promise(scheduled)), Effect.forever))
	log(`[vcs-queue] consumer on (poll ${opts.pollMs ?? 2_000} ms, batch ${BATCH_SIZE}, lease ${LEASE_SECONDS}s, scheduled sync every 12 h UTC)`)
	return { tick, scheduled }
}
