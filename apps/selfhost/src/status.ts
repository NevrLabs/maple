/**
 * NevrLabs selfhost (PATCHES #9): the status Worker as a Bun process.
 *
 * Runs `apps/status`'s unmodified request handler over Postgres storage (status-store.ts) instead of
 * Workers KV/R2/Cache. Caddy routes `/s/*` here, so a page is served same-origin at
 * `https://<maple host>/s/<org key>/<slug>` (behind whatever guards that host: CF Access on the public name).
 */
import { Array as A, Clock, Effect, Number as Num, String as S } from "effect"
import * as Config from "effect/Config"
import * as Option from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"
import { handleRequest } from "../../status/src/handler"
import { bunOgImage } from "../../status/src/og-image.bun"
import type { CachedValue, StatusStorage } from "../../status/src/ports"
import { StatusStorageError } from "../../status/src/ports"
import { ensureStatusSchema, statusDb, statusGet, statusList, statusPut } from "./status-store"

const call = <A>(store: StatusStorageError["store"], key: string, run: () => Promise<A>) =>
	Effect.tryPromise({
		try: run,
		catch: (cause) => new StatusStorageError({ message: `${store} call failed`, store, key, cause }),
	})

/** Stand-in for the colo cache: bounded, process-local. */
const CACHE_MAX = 500
const cache = new Map<string, CachedValue>()

/** Process-local limits matching the Worker's per-client and per-page budgets. */
const rateLimiter = (limit: number) => {
	const windows = new Map<string, { start: number; count: number }>()
	let sweepAt = 0
	return (key: string) =>
		Effect.gen(function* () {
			const now = yield* Clock.currentTimeMillis
			if (now >= sweepAt) {
				for (const [expiredKey, window] of windows) {
					if (Num.subtract(now, window.start) >= 60_000) windows.delete(expiredKey)
				}
				sweepAt = Num.sum(now, 60_000)
			}
			const window = windows.get(key)
			if (window && Num.subtract(now, window.start) < 60_000) {
				window.count = Num.increment(window.count)
				return window.count <= limit
			}
			if (!window && windows.size >= 10_000) return false
			windows.set(key, { start: now, count: 1 })
			return true
		})
}

type StatusStore = Omit<StatusStorage, "rateLimit" | "pageRateLimit">

const pgStorage = (db: ReturnType<typeof statusDb>): StatusStore => ({
	kvGet: (key) => call("kv", key, () => statusGet(db, "kv", key)),
	kvPut: (key, value) => call("kv", key, () => statusPut(db, "kv", key, value)),
	kvList: (prefix, limit) =>
		call("kv", prefix, () => statusList(db, prefix, limit)).pipe(
			Effect.map((page) => A.map(page.keys, (k) => k.name)),
		),
	r2Get: (key) => call("r2", key, () => statusGet(db, "r2", key)),
	cacheGet: (key) => Effect.sync(() => cache.get(key) ?? null),
	cachePut: (key, entry) =>
		Effect.sync(() => {
			if (cache.size >= CACHE_MAX && !cache.has(key)) cache.delete(cache.keys().next().value as string)
			cache.set(key, entry)
		}),
})

export const makeStatusFetch = (store: StatusStore, sharedOrigins: string) => {
	const hosts = new Set(
		A.map(
			A.filter(A.map(S.split(sharedOrigins, ","), S.trim), (origin) => origin !== ""),
			(origin) => new URL(origin).hostname,
		),
	)
	const storage: StatusStorage = { ...store, rateLimit: rateLimiter(10), pageRateLimit: rateLimiter(100) }
	return (request: Request) => {
		// Workers see cf-connecting-ip; behind Caddy the client is in x-forwarded-for.
		const forwarded = request.headers.get("x-forwarded-for")
		const ip = forwarded === null ? undefined : S.trim(S.split(forwarded, ",")[0])
		const headers = new Headers(request.headers)
		if (ip && !headers.has("cf-connecting-ip")) headers.set("cf-connecting-ip", ip)
		return Effect.runPromise(
			handleRequest(new Request(request, { headers }), {
				storage,
				nowMs: Effect.runSync(Clock.currentTimeMillis),
				randomId: () => SecureRandom.uuidV4Unsafe(),
				isSharedHost: (host) => hosts.has(host),
				ogImage: bunOgImage,
			}),
		)
	}
}

if (import.meta.main) {
	const url = Effect.runSync(Config.String("MAPLE_PG_URL"))
	const db = statusDb(url)
	await ensureStatusSchema(db)
	// Config.withDefault would swallow a malformed PORT as well as a missing one; option() defaults
	// only when the variable is absent, so PORT=abc still fails the boot loudly.
	const port = Option.getOrElse(Effect.runSync(Config.option(Config.Int("PORT"))), () => 3478)
	const origins = Option.getOrElse(
		Effect.runSync(Config.option(Config.String("MAPLE_STATUS_ORIGINS"))),
		() => "http://localhost",
	)
	const fetch = makeStatusFetch(pgStorage(db), origins)
	Bun.serve({ port, hostname: "0.0.0.0", fetch })
	Effect.runSync(Effect.logInfo(`maple-status (selfhost) listening on :${port}`))
}
