/**
 * NevrLabs selfhost: Maple's self-hosted session tokens, read and minted outside the route graph.
 *
 * Same wire format as `packages/auth` (HS256 over `sessionKey`; `sub`, `org_id`, `roles`, `authMode`,
 * `iat`, `exp`, `session_exp`), so the unmodified API keeps verifying every token. OIDC sessions add three
 * display claims the API ignores: `name`, `email`, `idp`. The role is carried as the API's own role names:
 * admin -> `root`, viewer -> `org:member` (non-admin everywhere upstream checks `isAdmin`).
 */
import { Number as Num, Option, Schema } from "effect"
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto"

/**
 * The session MAC key, derived exactly as `selfHostedSessionKey` in packages/auth (upstream #2828):
 * HKDF-SHA256 over `MAPLE_SESSION_SIGNING_SECRET` salted with the root password, or over the root
 * password alone when the secret is unset. Signing with anything else mints tokens the API refuses.
 */
export const sessionKey = (env: Record<string, string | undefined>): Buffer => {
	const rootPassword = env.MAPLE_ROOT_PASSWORD ?? ""
	const signingSecret = env.MAPLE_SESSION_SIGNING_SECRET?.trim() ? env.MAPLE_SESSION_SIGNING_SECRET : undefined
	const info = "maple/self-hosted-session-mac/v1"
	return Buffer.from(
		signingSecret === undefined
			? hkdfSync("sha256", rootPassword, "", info, 32)
			: hkdfSync("sha256", signingSecret, rootPassword, info, 32),
	)
}

/** HMAC key: `sessionKey(...)` in production; tests may pass a plain string. */
export type SessionSecret = Buffer | string

/** 12 hours. */
export const SESSION_TTL_SECONDS = 43_200
/** 7 days. */
export const SESSION_MAX_LIFETIME_SECONDS = 604_800

export type MapleRole = "admin" | "viewer"
export const ROLE_NAMES = { admin: "root", viewer: "org:member" } as const satisfies Record<MapleRole, string>

const Header = Schema.Struct({ alg: Schema.Literal("HS256") })
const decodeHeader = Schema.decodeOption(Schema.fromJsonString(Header))

const Claims = Schema.Struct({
	sub: Schema.String,
	org_id: Schema.String,
	roles: Schema.Array(Schema.String),
	authMode: Schema.Literal("self_hosted"),
	iat: Schema.Number,
	exp: Schema.optional(Schema.Number),
	session_exp: Schema.optional(Schema.Number),
	name: Schema.optional(Schema.String),
	email: Schema.optional(Schema.String),
	idp: Schema.optional(Schema.String),
})
const decodeClaims = Schema.decodeOption(Schema.fromJsonString(Claims))

export type SessionClaims = Readonly<typeof Claims.Type>

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url")

export const signSession = (claims: SessionClaims, secret: SessionSecret): string => {
	const data = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}`
	return `${data}.${createHmac("sha256", secret).update(data).digest("base64url")}`
}

/** The claims of a token we signed: `null` = not our signature, `None` = ours, but the header or claims do not decode. */
const signedClaims = (token: string, secret: SessionSecret): Option.Option<SessionClaims> | null => {
	const parts = token.split(".")
	if (parts.length !== 3) return null
	const [h, p, s] = parts as [string, string, string]
	const expected = Buffer.from(createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url"))
	const actual = Buffer.from(s)
	if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
	return Option.flatMap(decodeHeader(Buffer.from(h, "base64url").toString()), () =>
		decodeClaims(Buffer.from(p, "base64url").toString()),
	)
}

/**
 * Our signature over claims this file cannot read. The API decodes claims on its own terms (missing `roles` is
 * root there), so the gate must refuse these instead of passing them on unchecked.
 */
export const isUnreadableSession = (token: string, secret: SessionSecret): boolean => {
	const claims = signedClaims(token, secret)
	return claims !== null && Option.isNone(claims)
}

/** Signature + shape + time checks, mirroring `verifySelfHostedSessionToken`. `null` = not a valid session. */
export const readSession = (token: string, secret: SessionSecret, nowSeconds: number): SessionClaims | null => {
	const claims = signedClaims(token, secret)
	if (claims === null || Option.isNone(claims)) return null
	const c = claims.value
	if (c.iat > Num.sum(nowSeconds, 60)) return null
	if (c.exp !== undefined && nowSeconds >= c.exp) return null
	if (c.session_exp !== undefined && nowSeconds >= c.session_exp) return null
	if (Num.subtract(nowSeconds, c.iat) >= SESSION_MAX_LIFETIME_SECONDS) return null
	return c
}

export type Identity = Readonly<{
	sub: string
	role: MapleRole
	name?: string | undefined
	email?: string | undefined
	idp?: string | undefined
}>

/** A fresh login: `iat` now, a 12 h token, a 7 d absolute deadline. */
export const mintSession = (identity: Identity, orgId: string, secret: SessionSecret, nowSeconds: number) => {
	const sessionExp = Num.sum(nowSeconds, SESSION_MAX_LIFETIME_SECONDS)
	// An absent name, email or idp stays out of the token: JSON.stringify drops undefined.
	const claims: SessionClaims = {
		sub: identity.sub,
		org_id: orgId,
		roles: [ROLE_NAMES[identity.role]],
		authMode: "self_hosted",
		iat: nowSeconds,
		session_exp: sessionExp,
		name: identity.name,
		email: identity.email,
		idp: identity.idp,
	}
	return renewSession(claims, secret, nowSeconds)
}

/**
 * Renewal keeps the identity, the role and the absolute deadline; only `iat`/`exp` move. Keeping `iat` the
 * renewal time is what lets "sign out everywhere" (sessions_valid_after) cut renewed tokens too: a renewal
 * is only issued after the gate has checked the presented token against the users table.
 */
export const renewSession = (claims: SessionClaims, secret: SessionSecret, nowSeconds: number) => {
	const sessionExp = claims.session_exp ?? Num.sum(claims.iat, SESSION_MAX_LIFETIME_SECONDS)
	const exp = Num.ReducerMin.combine(Num.sum(nowSeconds, SESSION_TTL_SECONDS), sessionExp)
	const token = signSession({ ...claims, iat: nowSeconds, exp, session_exp: sessionExp }, secret)
	return { token, expiresAt: exp, sessionExpiresAt: sessionExp }
}

export const roleOf = (claims: SessionClaims): MapleRole =>
	claims.roles.some((role) => role === "root" || role === "org:admin") || claims.roles.length === 0 ? "admin" : "viewer"

export const bearerOf = (request: Request): string | undefined => {
	const header = request.headers.get("authorization")
	if (!header) return undefined
	const [scheme, token] = header.split(" ")
	return scheme?.toLowerCase() === "bearer" && token ? token : undefined
}
