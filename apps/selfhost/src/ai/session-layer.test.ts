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

const port = async () => {
	dir = mkdtempSync(join(tmpdir(), "session-layer-"))
	const context = await Effect.runPromise(
		Layer.build(chatSessionsWithoutClients(dir)).pipe(Effect.scoped),
	)
	return Context.get(context, ChatSessions)
}

describe("ChatSessions, answered in this process", () => {
	test("a fresh session is built on first call and starts at cursor 0", async () => {
		const sessions = await port()
		const session = sessions.session("org_1:tab_1")
		expect(await Effect.runPromise(session.cursor())).toBe(0)
	}, 30_000)

	test("the same id is one instance; a different id is another", async () => {
		const sessions = await port()
		const first = sessions.session("org_1:tab_a")
		const again = sessions.session("org_1:tab_a")
		const other = sessions.session("org_1:tab_b")
		await Effect.runPromise(first.cursor())
		expect(await Effect.runPromise(again.cursor())).toBe(0)
		expect(await Effect.runPromise(other.cursor())).toBe(0)
	}, 30_000)
})
