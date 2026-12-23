// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
// NevrLabs selfhost (PATCHES #5): the root's page context is what a page's grants query keys on. Upstream
// rebuilt the signed-in builder (`signedInPageContext`) on `isClerkAuthEnabled` alone, which is false
// self-hosted, so without the fork's rule a viewer would hold every permission again (run-21 review #2).
import { OrgId } from "@maple/domain"
import * as Toast from "@maple/views/kit/toast.helpers"
import { Option } from "effect"
import { afterEach, describe, expect, test, vi } from "vitest"

// The shell's favorites listener targets `window` at import; nothing here runs it.
vi.hoisted(() => Object.assign(globalThis, { window: new EventTarget() }))
import { initCustomer } from "../pages/onboarding/model/plan-gate"
import { AppRoute } from "../route"
import { ClerkPhase, PageChunkLoad, type RootModel, Session } from "./model"
import { initPreload } from "./preload"
import { connectContextOf, pageContextOf } from "./session"
import { initShell } from "./shell/state"

const ORG = OrgId.make("org_acme")

const signedIn: RootModel = {
	route: AppRoute.Home({ search: {} }),
	session: Session.SignedIn({ maybeOrgId: Option.some(ORG) }),
	clerk: ClerkPhase.Unused(),
	clerkSnapshot: null,
	customer: initCustomer(),
	knownToRenderApp: {},
	sessionTimeRange: null,
	timeZone: "UTC",
	shell: initShell({ isMobile: false, theme: "light", pinnedNamespaces: {}, dashboardFavorites: [] }),
	toasts: Toast.init("toasts"),
	toastActions: {},
	toastRootActions: {},
	page: null,
	pageChunkLoad: PageChunkLoad.Idle(),
	parked: [],
	signInVisit: 0,
	isPaletteOpen: false,
	isShortcutsOpen: false,
	isConnectOpen: false,
	isSupportChannelOpen: false,
	preload: initPreload(),
}

/** A stored selfhost session token carrying `roles`: only its payload is read (`identityOfToken`). */
const signInWithRoles = (roles: ReadonlyArray<string>) => {
	const payload = btoa(JSON.stringify({ sub: "oidc:ada", roles }))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "")
	const win = new EventTarget() as EventTarget & { sessionStorage: Storage }
	win.sessionStorage = { getItem: () => `header.${payload}.signature` } as unknown as Storage
	vi.stubGlobal("window", win)
}

describe("the root's page context and the selfhost role", () => {
	afterEach(() => vi.unstubAllGlobals())

	test("a signed-in viewer on a shell route waits for the session, which holds no grants for a viewer", () => {
		signInWithRoles(["org:member"])
		const context = Option.getOrThrow(pageContextOf(signedIn))
		expect(context.orgId).toBe(ORG)
		expect(context.requiresSession).toBe(true)
		// The provider connect drawer mounts on the same builder.
		expect(Option.getOrThrow(connectContextOf(signedIn)).requiresSession).toBe(true)
	})

	test("a signed-in admin and the break-glass root still hold every permission without a session", () => {
		signInWithRoles(["org:admin"])
		expect(Option.getOrThrow(pageContextOf(signedIn)).requiresSession).toBe(false)
		vi.unstubAllGlobals()
		expect(Option.getOrThrow(pageContextOf(signedIn)).requiresSession).toBe(false)
	})
})
