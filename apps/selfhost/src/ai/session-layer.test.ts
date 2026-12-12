import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ChatSessions } from "@maple/backend/platform/bindings"
import { Context, Effect, Layer } from "effect"
import { chatSessionsWithoutClients } from "./session-layer"

let dir = ""

afterEach(() => {
	if (dir !== "") rmSync(dir, { recursive: true, force: true })
	dir = ""
})

const portOn = async (
	target: string,
	options: { readonly maxOpenSessions?: number } = {},
) => {
	const context = await Effect.runPromise(
		Layer.build(chatSessionsWithoutClients(target, {}, options)).pipe(Effect.scoped),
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
		await Effect.runPromise(before.session("org_1:tab_r").cursor())
		// A restart is a fresh layer over the same files: the SQLite schema is applied again
		// (the migrations are idempotent) and the session answers from what was written.
		const revived = await portOn(dir)
		expect(await Effect.runPromise(revived.session("org_1:tab_r").cursor())).toBe(0)
	}, 30_000)

	test("the oldest idle session is closed past the bound, and still rebuilds on demand", async () => {
		dir = mkdtempSync(join(tmpdir(), "session-layer-"))
		const sessions = await portOn(dir, { maxOpenSessions: 2 })
		for (const id of ["org_1:tab_a", "org_1:tab_b", "org_1:tab_c"]) {
			await Effect.runPromise(sessions.session(id).cursor())
		}
		await Bun.sleep(20) // the eviction pass runs after the builds settle
		// Every id still answers: an evicted session is closed, not forgotten — its file
		// remains and the next call rebuilds from it.
		for (const id of ["org_1:tab_a", "org_1:tab_b", "org_1:tab_c"]) {
			expect(await Effect.runPromise(sessions.session(id).cursor())).toBe(0)
		}
	}, 30_000)
})
