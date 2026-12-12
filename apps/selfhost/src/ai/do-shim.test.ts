import { afterEach, describe, expect, test } from "bun:test"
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
		const inserted = ctx.storage.sql.exec<{ seq: number }>("INSERT INTO events (payload) VALUES (?) RETURNING seq", "a")
		expect(inserted.one().seq).toBe(1)
		ctx.storage.sql.exec("INSERT INTO events (payload) VALUES (?)", "b")
		expect(ctx.storage.sql.exec<{ payload: string }>("SELECT payload FROM events ORDER BY seq").toArray()).toEqual([
			{ payload: "a" },
			{ payload: "b" },
		])
		expect(ctx.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM events").one().n).toBe(2)
		expect(() => ctx.storage.sql.exec("SELECT payload FROM events WHERE seq = 99").one()).toThrow("no rows")
	})

	test("an alarm fires once, and a later setAlarm replaces it", async () => {
		let fired = 0
		const ctx = ctxFor(() => {
			fired += 1
		})
		await ctx.storage.setAlarm(Date.now() + 20)
		await ctx.storage.setAlarm(Date.now() + 20)
		await Bun.sleep(80)
		expect(fired).toBe(1)
	})

	test("deleteAlarm cancels the timer the session armed", async () => {
		let fired = 0
		const ctx = ctxFor(() => {
			fired += 1
		})
		await ctx.storage.setAlarm(Date.now() + 20)
		await ctx.storage.deleteAlarm()
		await Bun.sleep(60)
		expect(fired).toBe(0)
	})
})
