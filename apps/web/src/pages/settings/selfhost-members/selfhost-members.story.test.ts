// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
// NevrLabs selfhost (PATCHES #5): the self-hosted Members tab lists OIDC users and revokes them.
import { HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { Effect, type Scope } from "effect"
import { describe, expect, it } from "vitest"
import { Component } from "effect/ui"
import { ShowToast } from "../../../app-requests"
import {
	RunSelfhostUserAction,
	SelfhostMembersMessage,
	SelfhostMembersTab,
	type UsersList,
} from "./SelfhostMembersTab"

const scene = <E>(steps: Effect.Effect<void, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(steps))

const NOW = Date.parse("2026-12-03T12:00:00Z")

const LIST: UsersList = {
	you: "oidc:admin",
	users: [
		{
			sub: "root",
			email: null,
			name: "Root",
			idp: null,
			role: "admin",
			firstSeen: null,
			lastSeen: null,
			disabled: false,
			sessionsValidAfter: null,
			isBreakGlass: true,
		},
		{
			sub: "oidc:admin",
			email: "ada@example.com",
			name: "Ada",
			idp: "https://auth.example.com",
			role: "admin",
			firstSeen: "2026-12-01T00:00:00Z",
			lastSeen: "2026-12-03T11:00:00Z",
			disabled: false,
			sessionsValidAfter: null,
			isBreakGlass: false,
		},
		{
			sub: "oidc:viewer",
			email: "bob@example.com",
			name: "Bob",
			idp: "https://auth.example.com",
			role: "viewer",
			firstSeen: "2026-12-01T00:00:00Z",
			lastSeen: "2026-12-02T09:00:00Z",
			disabled: false,
			sessionsValidAfter: null,
			isBreakGlass: false,
		},
	],
}

const bobRow = Locator.attr("data-user-row", "oidc:viewer")
const disableBob = Locator.inside(bobRow, Locator.attr("data-user-action", "disable"))

describe("selfhost members tab", () => {
	it("lists the people who signed in; only other OIDC users have actions", () =>
		expect(
			scene(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(SelfhostMembersTab, {
						isAdmin: true,
						nowMs: NOW,
						timeZone: "UTC",
					})
					s.loaded("users", LIST)
					s.expect(Locator.text("Break-glass · always on"))
						.toExist()
						.expect(
							Locator.inside(Locator.attr("data-user-row", "oidc:admin"), Locator.text("You")),
						)
						.toExist()
						.expect(disableBob)
						.toExist()
						.expect(Locator.inside(bobRow, Locator.attr("data-user-role", "viewer")))
						.toExist()
				}),
			),
		).resolves.toBeUndefined())

	it("disabling a member sends the write for that member", () =>
		expect(
			scene(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(SelfhostMembersTab, {
						isAdmin: true,
						nowMs: NOW,
						timeZone: "UTC",
					})
					s.loaded("users", LIST)
					s.click(disableBob).expectExact(RunSelfhostUserAction)
					expect(s.pending[0]?.command.args).toEqual({
						sub: "oidc:viewer",
						action: "disable",
						label: "Bob",
					})
					s.resolve(
						RunSelfhostUserAction,
						SelfhostMembersMessage.SucceededAction({ action: "disable", label: "Bob" }),
					)
					s.resolve(ShowToast, Component.noop)
				}),
			),
		).resolves.toBeUndefined())

	it("a viewer sees the admin-only note and no table", () =>
		expect(
			scene(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(SelfhostMembersTab, {
						isAdmin: false,
						nowMs: NOW,
						timeZone: "UTC",
					})
					s.expect(
						Locator.text(
							"Only admins can see and manage Maple users. Roles are managed in your identity provider.",
						),
					)
						.toExist()
						.expect(Locator.attr("data-user-row"))
						.toBeAbsent()
				}),
			),
		).resolves.toBeUndefined())
})
