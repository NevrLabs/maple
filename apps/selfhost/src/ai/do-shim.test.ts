import { afterEach, describe, expect, test } from "bun:test"
import { DateTime } from "effect"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { openSessionCtx } from "./do-shim"

let dir = ""
const ctxFor = (onAlarm: () => void = () => {}) => {
	dir = mkdtempSync(join(tmpdir(), "do-shim-"))
	return openSessionCtx({ dir, sessionId: "org_1:tab_1", onAlarm })
}

afterEach(() => {
	if (dir !== "") rmSync(dir, { recursive: true, force: true })
	dir = ""
})

describe("durable object shim", () => {
	test("exec keeps rows and parameters, and one() insists on a row", () => {
		const ctx = ctxFor()
		ctx.storage.sql.exec("CREATE TABLE events (seq INTEGER PRIMARY KEY, payload TEXT)")
		const inserted = ctx.storage.sql.exec<{ seq: number }>(
			"INSERT INTO events (payload) VALUES (?) RETURNING seq",
			"a",
		)
		expect(inserted.one().seq).toBe(1)
		ctx.storage.sql.exec("INSERT INTO events (payload) VALUES (?)", "b")
		expect(
			ctx.storage.sql.exec<{ payload: string }>("SELECT payload FROM events ORDER BY seq").toArray(),
		).toEqual([{ payload: "a" }, { payload: "b" }])
		expect(ctx.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM events").one().n).toBe(2)
		expect(() => ctx.storage.sql.exec("SELECT payload FROM events WHERE seq = 99").one()).toThrow(
			"no rows",
		)
	})

	test("an alarm fires once, and a later setAlarm replaces it", async () => {
		let fired = 0
		const ctx = ctxFor(() => {
			fired += 1
		})
		await ctx.storage.setAlarm(DateTime.nowUnsafe().epochMilliseconds + 20)
		await ctx.storage.setAlarm(DateTime.nowUnsafe().epochMilliseconds + 20)
		await Bun.sleep(80)
		expect(fired).toBe(1)
	})

	test("deleteAlarm cancels the timer the session armed", async () => {
		let fired = 0
		const ctx = ctxFor(() => {
			fired += 1
		})
		await ctx.storage.setAlarm(DateTime.nowUnsafe().epochMilliseconds + 20)
		await ctx.storage.deleteAlarm()
		await Bun.sleep(60)
		expect(fired).toBe(0)
	})

	test("a migration starting with a write runs every statement", () => {
		const ctx = ctxFor()
		ctx.storage.sql.exec("CREATE TABLE old_data (n INTEGER)")
		ctx.migrate("INSERT INTO old_data VALUES (7); CREATE TABLE new_data AS SELECT n FROM old_data;")
		expect(ctx.storage.sql.exec<{ n: number }>("SELECT n FROM new_data").one().n).toBe(7)
		ctx.close()
	})

	test("a multi-statement script executes every statement, comments included", () => {
		const ctx = ctxFor()
		// The migration files look exactly like this: comment first, several statements.
		ctx.migrate(
			"-- the session's schema\nCREATE TABLE t (a INTEGER PRIMARY KEY);\nINSERT INTO t (a) VALUES (1);\nINSERT INTO t (a) VALUES (2);",
		)
		expect(ctx.storage.sql.exec<{ a: number }>("SELECT a FROM t ORDER BY a").toArray()).toEqual([
			{ a: 1 },
			{ a: 2 },
		])
		ctx.close()
	})

	test("close releases the handle, is idempotent, and a reopen recovers the data", () => {
		const ctx = ctxFor()
		ctx.storage.sql.exec("CREATE TABLE t (a INTEGER)")
		ctx.storage.sql.exec("INSERT INTO t (a) VALUES (7)")
		ctx.close()
		ctx.close() // idempotent
		expect(() => ctx.storage.sql.exec("SELECT a FROM t")).toThrow()
		// A restart is a fresh open of the same file; the session's own (idempotent) migrations
		// re-run on top, and what the session wrote is still there.
		const reopened = openSessionCtx({ dir, sessionId: "org_1:tab_1", onAlarm: () => {} })
		reopened.storage.sql.exec("CREATE TABLE IF NOT EXISTS t (a INTEGER)")
		expect(reopened.storage.sql.exec<{ a: number }>("SELECT a FROM t").one().a).toBe(7)
		reopened.close()
	})
})
