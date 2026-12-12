/**
 * A Durable Object stand-in for the self-host stack.
 *
 * `apps/ai/src/chat/ChatSession.ts` reads exactly three things off its object: `ctx.storage.sql`
 * (SQLite, `exec<T>(sql, ...params).toArray()/.one()`), `ctx.storage.setAlarm/deleteAlarm/deleteAll`,
 * and `ctx.waitUntil`. That is the whole surface — so the session logic (the turn, the transcript,
 * the claim) runs unchanged on Bun if those three exist. One SQLite file per session id, because the
 * session's SQL is written as if it owned the database (`SELECT ... FROM session`, no namespace).
 */
import { Database } from "bun:sqlite"
import { mkdirSync } from "node:fs"
import { join } from "node:path"

/** The cursor `SqlStorage.exec` returns: workerd's full surface, so adapters see what they expect. */
export interface SqlCursor<T> extends Iterable<T> {
	toArray(): ReadonlyArray<T>
	one(): T
	raw(): ReadonlyArray<ReadonlyArray<unknown>>
	get columnNames(): ReadonlyArray<string>
	get rowsRead(): number
	get rowsWritten(): number
}

export type SqlExec = <T>(query: string, ...params: ReadonlyArray<unknown>) => SqlCursor<T>

export interface DurableObjectCtx {
	readonly id: { readonly name: string; readonly toString: () => string }
	readonly storage: {
		readonly sql: { readonly exec: SqlExec }
		setAlarm(at: number): Promise<void>
		deleteAlarm(): Promise<void>
		deleteAll(): Promise<void>
	}
	waitUntil(promise: Promise<unknown>): void
	/** The shim's own lifecycle hook (workerd has no equivalent): close the SQLite handle. */
	close(): void
}

const cursorOf = <T>(rows: ReadonlyArray<T>, columns: ReadonlyArray<string>): SqlCursor<T> => ({
	toArray: () => rows,
	one: () => {
		const first = rows[0]
		if (first === undefined) throw new Error("no rows")
		return first
	},
	raw: () => rows.map((row) => Object.values(row as Record<string, unknown>)),
	columnNames: columns,
	rowsRead: rows.length,
	rowsWritten: 0,
	[Symbol.iterator]: () => rows[Symbol.iterator](),
})

const execOf =
	(db: Database): SqlExec =>
	<T>(query: string, ...params: ReadonlyArray<unknown>): SqlCursor<T> => {
		// Migration files contain multiple statements. Single writes can return rows (RETURNING seq).
		if (params.length === 0 && !/^\s*(select|with|pragma|explain|insert|update|delete|replace)\b/i.test(query)) {
			db.exec(query)
			return cursorOf<T>([], [])
		}
		const statement = db.query(query)
		const rows = (statement.all(...(params as Array<never>)) as ReadonlyArray<T>) ?? []
		return cursorOf(rows, statement.columnNames)
	}

/** Alarms live in this process: one timer per session, replaced on every `setAlarm`. */
const alarms = new Map<string, ReturnType<typeof setTimeout>>()

/**
 * Open (or reopen) the object for `sessionId`. `onAlarm` runs when a timer the session armed fires;
 * the caller passes the session's own alarm handler.
 */
export const openSessionCtx = (options: {
	readonly dir: string
	readonly sessionId: string
	readonly onAlarm: () => void
	readonly waitUntil?: (promise: Promise<unknown>) => void
}): DurableObjectCtx => {
	mkdirSync(options.dir, { recursive: true })
	const db = new Database(join(options.dir, `${options.sessionId.replace(/[^A-Za-z0-9_-]/g, "_")}.sqlite`), {
		create: true,
	})
	db.exec("PRAGMA journal_mode = WAL")
	// Closing a SQLite handle checkpoints and drops its WAL sidecars; eviction relies on this.
	let open = true
	const waitUntil = options.waitUntil ?? ((promise: Promise<unknown>) => void promise.catch(() => {}))
	return {
		id: { name: options.sessionId, toString: () => options.sessionId },
		close: () => {
			if (!open) return
			open = false
			db.close()
		},
		storage: {
			sql: { exec: execOf(db) },
			setAlarm: async (at) => {
				const existing = alarms.get(options.sessionId)
				if (existing !== undefined) clearTimeout(existing)
				const delay = Math.max(0, at - Date.now())
				alarms.set(
					options.sessionId,
					setTimeout(() => {
						alarms.delete(options.sessionId)
						options.onAlarm()
					}, delay),
				)
			},
			deleteAlarm: async () => {
				const existing = alarms.get(options.sessionId)
				if (existing !== undefined) clearTimeout(existing)
				alarms.delete(options.sessionId)
			},
			deleteAll: async () => {
				db.exec("PRAGMA writable_schema = ON")
				db.close()
			},
		},
		waitUntil,
	}
}
