/**
 * NevrLabs selfhost (PATCHES #5): who the self-hosted session belongs to, read from the session token itself.
 *
 * The token is the one the API verifies on every request; these display claims (`name`, `email`, `roles`) are read
 * here only to label the UI and hide controls a viewer cannot use — the server gate is what enforces the role.
 * Root (break-glass) tokens carry no name: they read as "Root", admin.
 */
import { Array as Arr, Option, Schema, String as Str } from "effect"
import { readSessionTokenSync } from "./auth-api"

export type SessionRole = "admin" | "viewer"
export type SelfhostIdentity = Readonly<{
	sub: string
	name: string
	email: string | null
	role: SessionRole
	isBreakGlass: boolean
}>

/**
 * No readable token: nobody, and never root. A tab can sit here with its shell still drawn: Log out clears the
 * token before it leaves the page, so "Stay" on an unsaved-changes prompt ends in this state. The role only keeps
 * controls drawn; the server refuses every request without a token.
 */
const NOBODY: SelfhostIdentity = {
	sub: "",
	name: "Signed out",
	email: null,
	role: "admin",
	isBreakGlass: false,
}

const percentEncoded = (byte: string): string =>
	`%${Str.padStart(Option.getOrElse(Str.charCodeAt(byte, 0), () => 0).toString(16), 2, "0")}`

/** `atob` and `decodeURIComponent` throw on bad base64 and on bytes that are not UTF-8: no text, then. */
const textOf = Option.liftThrowable((segment: string) => {
	const base64 = Str.replaceAll(Str.replaceAll(segment, "-", "+"), "_", "/")
	return decodeURIComponent(Arr.join(Array.from(atob(base64), percentEncoded), ""))
})

/** Each claim is checked where it is read, so a wrongly typed one costs only itself. */
const claimsOf = Schema.decodeOption(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)))

/** The identity in a session token; nobody for a missing token or one that cannot be read. */
export const identityOfToken = (token: string | null): SelfhostIdentity => {
	const claims = Arr.get(Str.split(token ?? "", "."), 1).pipe(
		Option.flatMap(textOf),
		Option.flatMap(claimsOf),
		Option.getOrNull,
	)
	if (claims === null || typeof claims.sub !== "string") return NOBODY
	const roles = Arr.isArray(claims.roles) ? Arr.filter(claims.roles, Str.isString) : []
	const isAdmin = roles.length === 0 || roles.includes("root") || roles.includes("org:admin")
	const email = typeof claims.email === "string" && claims.email !== "" ? claims.email : null
	const name =
		typeof claims.name === "string" && claims.name !== ""
			? claims.name
			: (email ?? (claims.sub === "root" ? "Root" : claims.sub))
	return {
		sub: claims.sub,
		name,
		email,
		role: isAdmin ? "admin" : "viewer",
		isBreakGlass: !Str.startsWith("oidc:")(claims.sub),
	}
}

/** The signed-in identity of this tab (self-hosted mode). */
export const selfhostIdentity = (): SelfhostIdentity => identityOfToken(readSessionTokenSync())

/** A viewer session: hide create/edit controls (the server refuses them anyway). */
export const isViewerSession = (): boolean => selfhostIdentity().role === "viewer"
