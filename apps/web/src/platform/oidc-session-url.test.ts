import { Effect } from "effect"
import { afterEach, expect, test, vi } from "vitest"
import { adoptOidcSessionFromUrl } from "./auth-api"

afterEach(() => vi.unstubAllGlobals())

/** The dashboard booting at `/?tab=a` with this fragment: what it stored, and the address left behind. */
const bootAt = (hash: string) => {
	const stored = new Map<string, string>()
	const addresses: Array<string> = []
	const sessionStorage = {
		getItem: (key: string) => stored.get(key) ?? null,
		setItem: (key: string, value: string) => {
			stored.set(key, value)
		},
	}
	vi.stubGlobal("sessionStorage", sessionStorage)
	vi.stubGlobal("window", {
		sessionStorage,
		location: { hash, pathname: "/", search: "?tab=a" },
		history: {
			state: null,
			replaceState: (_state: unknown, _title: string, url: string) => {
				addresses.push(url)
			},
		},
	})
	Effect.runSync(adoptOidcSessionFromUrl)
	return { tokens: [...stored.values()], addresses }
}

test("the sign-in callback's token is stored and leaves the address bar", () => {
	expect(bootAt("#maple_session=head.body.sig")).toEqual({
		tokens: ["head.body.sig"],
		addresses: ["/?tab=a"],
	})
})

test("a malformed sign-in link signs nobody in, leaves the address bar, and does not stop the boot", () => {
	expect(bootAt("#maple_session=%")).toEqual({ tokens: [], addresses: ["/?tab=a"] })
})
