// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
// NevrLabs selfhost (PATCHES #4): "Sign in with <provider>" beside the root password.
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { Effect, type Scope } from "effect"
import { describe, expect, it } from "vitest"
import { apiBaseUrl } from "../../../platform/api-base-url"
import { SignInPageNoDeps } from "./SignInPage"

const scene = <E>(steps: Effect.Effect<void, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(steps))

const oidcButton = HtmlLocator.role("button", { name: "Sign in with Noovoleum SSO" })
const oidcForm = Locator.attr("data-oidc-form")
const refusal = Locator.attr("data-oidc-error")

describe("self-hosted sign-in with OIDC", () => {
	it("shows the provider button as a GET form to the API's start route, above the password", () =>
		expect(
			scene(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(SignInPageNoDeps, { oidcProvider: "Noovoleum SSO" })
					s.expect(oidcButton)
						.toExist()
						.expect(oidcForm)
						.toHaveAttribute("method", "get")
						.expect(oidcForm)
						.toHaveAttribute("action", `${apiBaseUrl}/api/auth/oidc/start`)
						.expect(HtmlLocator.label("Root password"))
						.toExist()
						.expect(refusal)
						.toBeAbsent()
				}),
			),
		).resolves.toBeUndefined())

	it("shows the callback's refusal", () =>
		expect(
			scene(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(SignInPageNoDeps, {
						oidcProvider: "Noovoleum SSO",
						oidcError: "Your account has no Maple role.",
					})
					s.expect(refusal).toHaveText("Your account has no Maple role.")
				}),
			),
		).resolves.toBeUndefined())

	it("has no OIDC button when the build names no provider", () =>
		expect(
			scene(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(SignInPageNoDeps, { oidcProvider: null })
					s.expect(oidcForm).toBeAbsent()
				}),
			),
		).resolves.toBeUndefined())
})
