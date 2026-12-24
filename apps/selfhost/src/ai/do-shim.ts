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
import { DateTime, Number as Num } from "effect"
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
	migrate(script: string): void
	close(): void
	readonly id: { readonly name: string; readonly toString: () => string }
	readonly storage: {
		readonly sql: { readonly exec: SqlExec }
		setAlarm(at: number): Promise<void>
		deleteAlarm(): Promise<void>
		deleteAll(): Promise<void>
	}
	waitUntil(promise: Promise<unknown>): void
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
		const statement = db.query(query)
		const rows = (statement.all(...(params as Array<never>)) as ReadonlyArray<T>) ?? []
		return cursorOf(rows, statement.columnNames)
	}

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
	const db = new Database(
		join(options.dir, `${options.sessionId.replace(/[^A-Za-z0-9_-]/g, "_")}.sqlite`),
		{
			create: true,
		},
	)
	let alarm: ReturnType<typeof setTimeout> | undefined
	let open = true
	const close = () => {
		if (!open) return
		open = false
		clearTimeout(alarm)
		db.close()
	}
	const waitUntil = options.waitUntil ?? ((promise: Promise<unknown>) => void promise.catch(() => {}))
	return {
		close,
		migrate: (script) => {
			db.run(script)
		},
		id: { name: options.sessionId, toString: () => options.sessionId },
		storage: {
			sql: { exec: execOf(db) },
			setAlarm: async (at) => {
				clearTimeout(alarm)
				alarm = setTimeout(
					options.onAlarm,
					Num.ReducerMax.combine(0, Num.subtract(at, DateTime.nowUnsafe().epochMilliseconds)),
				)
			},
			deleteAlarm: async () => {
				clearTimeout(alarm)
			},
			deleteAll: async () => {
				db.transaction(() => {
					db.run(`DROP TABLE IF EXISTS events;
						DROP TABLE IF EXISTS session;
						DROP TABLE IF EXISTS history_snapshot;
						DROP TABLE IF EXISTS review_checkpoints;`)
				})()
			},
		},
		waitUntil,
	}
}
