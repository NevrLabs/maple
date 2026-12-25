import { Option, String as Str } from "effect"

const authMode = Option.map(Option.fromNullishOr(import.meta.env.VITE_MAPLE_AUTH_MODE), (mode) =>
	Str.toLowerCase(Str.trim(mode)),
).pipe(Option.getOrUndefined)

const mapleAuthMode = authMode === "clerk" ? "clerk" : "self_hosted"
export const isClerkAuthEnabled = mapleAuthMode === "clerk"

/**
 * NevrLabs selfhost: `VITE_MAPLE_OIDC=<provider label>` adds "Sign in with <label>" to the root-password page, for
 * any OIDC provider (`Zitadel`, `Authentik`, `Noovoleum SSO`). `zitadel` (the first release's value) reads `Zitadel`.
 */
const oidcEnv: unknown = import.meta.env.VITE_MAPLE_OIDC
const oidcLabel = Str.isString(oidcEnv) ? Str.trim(oidcEnv) : ""
export const oidcProvider: string | null =
	isClerkAuthEnabled || oidcLabel === "" || Str.toLowerCase(oidcLabel) === "off"
		? null
		: Str.toLowerCase(oidcLabel) === "zitadel"
			? "Zitadel"
			: oidcLabel
