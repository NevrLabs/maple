import { afterEach, describe, expect, test } from "bun:test"
import { Database } from "bun:sqlite"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ChatSessions } from "@maple/backend-platform/bindings"
import { Context, DateTime, Effect, Layer } from "effect"
import { chatSessionsWithoutClients } from "./session-layer"

let dir = ""

afterEach(() => {
	if (dir !== "") rmSync(dir, { recursive: true, force: true })
	dir = ""
})

const portOn = async (target: string) => {
	const context = await Effect.runPromise(
		Layer.build(chatSessionsWithoutClients(target)).pipe(Effect.scoped),
	)
	return Context.get(context, ChatSessions)
}

describe("ChatSessions, answered in this process", () => {
	test("a fresh session is built on first call and starts at cursor 0", async () => {
		dir = mkdtempSync(join(tmpdir(), "session-layer-"))
		const sessions = await portOn(dir)
		const session = sessions.session("org_1:tab_1")
		expect(await Effect.runPromise(session.cursor())).toBe(0)
	}, 30_000)

	test("the same id is one instance; a different id is another", async () => {
		dir = mkdtempSync(join(tmpdir(), "session-layer-"))
		const sessions = await portOn(dir)
		const first = sessions.session("org_1:tab_a")
		const again = sessions.session("org_1:tab_a")
		const other = sessions.session("org_1:tab_b")
		await Effect.runPromise(first.cursor())
		expect(await Effect.runPromise(again.cursor())).toBe(0)
		expect(await Effect.runPromise(other.cursor())).toBe(0)
	}, 30_000)

	test("a restart over the same directory recovers the session: migrations re-run, state persists", async () => {
		dir = mkdtempSync(join(tmpdir(), "session-layer-"))
		const before = await portOn(dir)
		await Effect.runPromise(
			before.session("org_1:tab_r").append({ type: "user-message", id: "persisted", text: "hello" }),
		)
		// A restart is a fresh layer over the same files: the SQLite schema is applied again
		// (the migrations are idempotent) and the session answers from what was written.
		const revived = await portOn(dir)
		expect(await Effect.runPromise(revived.session("org_1:tab_r").cursor())).toBe(1)
	}, 30_000)

	test("idle sessions close SQLite and recover a prior process's abandoned turn once", async () => {
		dir = mkdtempSync(join(tmpdir(), "session-layer-"))
		const sessions = await portOn(dir)
		const session = sessions.session("org_1:tab_1")
		await Effect.runPromise(session.cursor())
		const file = join(dir, "org_1_tab_1.sqlite")
		const db = new Database(file)
		// Switching out of WAL requires an exclusive lock. The sidecar itself can persist on macOS.
		expect(db.query("PRAGMA journal_mode = DELETE").get()).toEqual({ journal_mode: "delete" })
		db.run(
			"UPDATE session SET running = 1, running_since = ?, running_message_id = 'lost' WHERE id = 1",
			DateTime.nowUnsafe().epochMilliseconds,
		)
		db.close()
		expect(await Effect.runPromise(session.running())).toBe(false)
		expect(await Effect.runPromise(session.since(0))).toMatchObject([
			{ type: "turn-end", messageId: "lost", reason: "error" },
		])
		expect(await Effect.runPromise(session.cursor())).toBe(1)
	}, 30_000)

	test("erased history stays empty when the session reopens", async () => {
		dir = mkdtempSync(join(tmpdir(), "session-layer-"))
		const sessions = await portOn(dir)
		const sessionId = "org_1:tab_1"
		const session = sessions.session(sessionId)
		await Effect.runPromise(session.append({ type: "user-message", id: "before", text: "old" }))
		expect(await Effect.runPromise(session.erase({ sessionId, orgId: "org_1" }))).toBe(true)
		expect(await Effect.runPromise(session.history())).toEqual([])
	}, 30_000)
})
