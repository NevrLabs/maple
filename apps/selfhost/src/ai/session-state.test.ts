import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { dischargeRuntimeContext } from "@maple/infra/worker-runtime"
import { Effect } from "effect"
import { openSessionCtx } from "./do-shim"
import { durableObjectState } from "./session-state"

let dir = ""

afterEach(() => {
	if (dir !== "") rmSync(dir, { recursive: true, force: true })
	dir = ""
})

describe("the session's Effect view over the shim", () => {
	test("alchemy's storage writes into the shim's database, and reads the same rows", async () => {
		dir = mkdtempSync(join(tmpdir(), "session-state-"))
		const ctx = openSessionCtx({ dir, sessionId: "org_1:tab_1", onAlarm: () => {} })
		const state = durableObjectState(ctx)
		expect(state.id.name).toBe("org_1:tab_1")

		// Through the adapter: alchemy's `sql.exec` is Effect-flavoured, so it is run, not called.
		// The cursor each write answers is dropped: `asVoid` keeps it from floating.
		const run = (query: string, ...params: ReadonlyArray<string>) =>
			Effect.runPromise(
				dischargeRuntimeContext(state.storage.sql.exec(query, ...params)).pipe(Effect.asVoid),
			)
		await run("CREATE TABLE session (body TEXT)")
		await run("INSERT INTO session (body) VALUES (?)", "hello")

		// Read back through the shim itself: one database, so alchemy is not keeping a second one.
		expect(ctx.storage.sql.exec<{ body: string }>("SELECT body FROM session").toArray()).toEqual([
			{ body: "hello" },
		])
	})
})
