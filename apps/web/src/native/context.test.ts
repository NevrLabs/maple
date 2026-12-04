// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
// NevrLabs selfhost (PATCHES #5): a viewer's native context requires the session, so a native page's grants query
// runs and reads the viewer as no grants instead of the every-permission default of a self-hosted operator.
import { OrgId } from "@maple/domain"
import { afterEach, describe, expect, test, vi } from "vitest"
import type { PageContext } from "./page-context"
import { sessionRequired, toNativeContext } from "./context"

const context: PageContext = { orgId: OrgId.make("org_acme"), pinnedNamespace: null, timeZone: "UTC" }

/** A stored selfhost session token carrying `roles`: only its payload is read (`identityOfToken`). */
const signInWithRoles = (roles: ReadonlyArray<string>) => {
	const payload = btoa(JSON.stringify({ sub: "oidc:ada", roles }))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "")
	vi.stubGlobal("window", { sessionStorage: { getItem: () => `header.${payload}.signature` } })
}

describe("native context and the selfhost role", () => {
	afterEach(() => vi.unstubAllGlobals())

	test("a self-hosted operator has no session to wait for: every permission", () => {
		expect(toNativeContext(context).requiresSession).toBe(false)
	})

	test("a viewer's context requires the session, which holds no grants for a viewer", () => {
		signInWithRoles(["org:member"])
		expect(toNativeContext(context).requiresSession).toBe(true)
		// The root's page context (`root/session.ts` `pageContextOf`) reads the same rule.
		expect(sessionRequired()).toBe(true)
	})

	test("an admin's context still needs no session", () => {
		signInWithRoles(["org:admin"])
		expect(toNativeContext(context).requiresSession).toBe(false)
		expect(sessionRequired()).toBe(false)
	})
})
