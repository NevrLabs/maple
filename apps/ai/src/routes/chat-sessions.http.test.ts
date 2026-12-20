import { assert, describe, it } from "@effect/vitest"
import {
	AuthorizationUnavailableError,
	InvestigationFreeformSubject,
	InvestigationId,
	OrgId,
	RoleName,
	UserId,
} from "@maple/domain/http"
import * as Policy from "@maple/domain/policy"
import { fakeChatSessionsLayer } from "@maple/backend/testing/chat-sessions-fake"
import { envPorts } from "@maple/backend/platform/env-ports-worker"
import { Clock, ConfigProvider, Effect, Layer, Schema, String as Str } from "effect"
import { HttpRouter } from "effect/http"
import type { ChatSessionStub } from "@maple/domain/chat-session-stub"
import { Env } from "@maple/backend/platform/Env"
import { Database } from "@maple/backend/platform/DatabaseLive"
import { useFreshTestDb, type TestDb } from "@maple/backend/testing/test-pglite"
import { AuthService } from "@maple/backend/services/auth/AuthService"
import { ApiKeysService } from "@maple/backend/services/org/ApiKeysService"
import { ErrorActorsService } from "@maple/backend/services/errors/ErrorActorsService"
import { connectorSessionId, MAX_CHAT_SEND_TEXT_CHARS } from "@maple/domain/chat-session"
import { Investigations } from "@maple/db/tables"
import * as PG from "@maple-dev/effect-orm/postgres"
import { ChatConnectorId, ChatConversationKey } from "@maple/primitives"
import { ChatSessionsRouter } from "./chat-sessions.http"

const freshDb = useFreshTestDb()

const ORG = Schema.decodeSync(OrgId)("org_chat")
const USER = Schema.decodeSync(UserId)("user_chat")
const INTERNAL_TOKEN = "chat-internal-service-token"
const connectorId = Schema.decodeSync(ChatConnectorId)("testchat")
const conversationKey = Schema.decodeSync(ChatConversationKey)("c1")
/** A real investigation row's id: the session id claims it, the seed makes the claim true. */
const INVESTIGATION_ID = "00000000-0000-4000-8000-000000000001"
const SESSION_PATH = `/api/chat/sessions/${encodeURIComponent(`${ORG}:inv-${INVESTIGATION_ID}`)}`

/** The row an `inv-` session id needs, so `resolveSession` finds a real investigation behind it. */
const seedInvestigation = (testDb: TestDb, orgId = ORG) =>
	Effect.gen(function* () {
		const database = yield* Database
		const now = yield* Clock.currentTimeMillis
		yield* database.execute((db) =>
			db.run(
				PG.insertInto(Investigations).values({
					id: Schema.decodeSync(InvestigationId)(INVESTIGATION_ID),
					orgId,
					status: "investigating",
					seededBy: "user",
					subjectJson: new InvestigationFreeformSubject({
						type: "freeform",
						title: "seed",
						prompt: "seed",
						contextRefs: [],
					}),
					createdAt: now,
					updatedAt: now,
				}),
			),
		)
	}).pipe(Effect.provide(testDb.layer))

const config = ConfigProvider.layer(
	ConfigProvider.fromUnknown({
		TINYBIRD_HOST: "https://api.tinybird.co",
		TINYBIRD_TOKEN: "test-token",
		MAPLE_AUTH_MODE: "self_hosted",
		MAPLE_ROOT_PASSWORD: "test-root-password",
		MAPLE_DEFAULT_ORG_ID: "org_chat",
		MAPLE_APP_BASE_URL: "https://app.example.com",
		MAPLE_INGEST_KEY_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
		MAPLE_INGEST_KEY_LOOKUP_HMAC_KEY: "maple-test-lookup-secret",
		INTERNAL_SERVICE_TOKEN: INTERNAL_TOKEN,
	}),
)

type BeginTurnInput = Parameters<ChatSessionStub["beginTurn"]>[0]

/** A `ChatSession` Durable Object that records the turns it is asked to start. */
const makeStub = (turns: Array<BeginTurnInput>): ChatSessionStub => ({
	cursor: () => Promise.resolve(0),
	running: () => Promise.resolve(false),
	history: () => Promise.resolve([]),
	since: () => Promise.resolve([]),
	subscribe: () => Promise.resolve(new ReadableStream<Uint8Array>()),
	append: () => Promise.resolve(0),
	beginTurn: (input) => {
		turns.push(input)
		return Promise.resolve({
			cursor: turns.length,
			messageId: input.messageId,
			turnMessageId: `turn-${turns.length}`,
		})
	},
	settleProposal: () => Promise.resolve("unknown"),
	holdsTurn: () => Promise.resolve(false),
	endTurn: () => Promise.resolve(),
	abort: () => Promise.resolve(),
	erase: () => Promise.resolve(false),
})

/**
 * The router over the services production gives it, and nothing else in the request context:
 * every service a handler needs has to have been captured while the router was built. This is
 * the shape that answered every chat request with "Service not found" until it was.
 */
const makeRouterLayer = (
	testDb: TestDb,
	turns: Array<BeginTurnInput>,
	auth: Layer.Layer<AuthService, never, Layer.Services<typeof AuthService.layer>> = AuthService.layer,
	stub: () => Partial<ChatSessionStub> = () => makeStub(turns),
) => {
	const base = Layer.mergeAll(testDb.layer, Env.layer.pipe(Layer.provide(config)))
	const workerEnv = Layer.merge(envPorts({}), fakeChatSessionsLayer(stub))
	return ChatSessionsRouter.pipe(
		Layer.provide(
			Layer.mergeAll(
				ApiKeysService.layer.pipe(Layer.provide(base)),
				auth.pipe(Layer.provide(base)),
				ErrorActorsService.layer.pipe(Layer.provide(base)),
				base,
				workerEnv,
			),
		),
	)
}

const withHandler = (
	testDb: TestDb,
	turns: Array<BeginTurnInput>,
	body: (handler: (request: Request) => Promise<Response>) => Effect.Effect<void>,
	auth?: Parameters<typeof makeRouterLayer>[2],
	stub?: Parameters<typeof makeRouterLayer>[3],
) => {
	const { handler, dispose } = HttpRouter.toWebHandler(makeRouterLayer(testDb, turns, auth, stub), {
		disableLogger: true,
	})
	return body((request) => handler(request)).pipe(Effect.ensuring(Effect.promise(dispose)))
}

const send = (
	handler: (request: Request) => Promise<Response>,
	headers: Record<string, string>,
	text = "hello",
	sessionPath: string = SESSION_PATH,
) =>
	Effect.promise(() =>
		handler(
			new Request(`http://api.localhost${sessionPath}/messages`, {
				method: "POST",
				headers: { "content-type": "application/json", ...headers },
				body: JSON.stringify({ text }),
			}),
		),
	)

/** Mint a real key for the org so the API-key branch of the tenant resolver runs. */
const mintApiKey = (testDb: TestDb) =>
	Effect.gen(function* () {
		const apiKeys = yield* ApiKeysService
		const created = yield* apiKeys.create(ORG, USER, { name: "chat-test", kind: "standard" })
		return created.secret
	}).pipe(
		Effect.provide(
			ApiKeysService.layer.pipe(
				Layer.provide(Layer.mergeAll(testDb.layer, Env.layer.pipe(Layer.provide(config)))),
			),
		),
	)

/**
 * A signed-in session for the session's org: the self-hosted root login, its default org.
 * Minted on the real clock, since the handler verifies the token's expiry against it.
 */
const mintSession = (testDb: TestDb) =>
	Effect.promise(() =>
		Effect.runPromise(
			Effect.gen(function* () {
				const auth = yield* AuthService
				const login = yield* auth.loginSelfHosted("test-root-password").pipe(Effect.orDie)
				return login.token
			}).pipe(
				Effect.provide(
					AuthService.layer.pipe(
						Layer.provide(Layer.mergeAll(testDb.layer, Env.layer.pipe(Layer.provide(config)))),
					),
				),
			),
		),
	)

describe("ChatSessionsRouter", () => {
	it.effect("refuses an API key of the session's own org: chat is session-only", () =>
		Effect.gen(function* () {
			{
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []

				const key = yield* mintApiKey(testDb)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const posted = yield* send(handler, { authorization: `Bearer ${key}` })
						assert.strictEqual(posted.status, 401)
						const history = yield* Effect.promise(() =>
							handler(
								new Request(`http://api.localhost${SESSION_PATH}/history`, {
									headers: { authorization: `Bearer ${key}` },
								}),
							),
						)
						assert.strictEqual(history.status, 401)
						assert.strictEqual(turns.length, 0)
					}),
				)
			}
			{
				// starts a turn for a signed-in caller of the session's own org
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []

				const key = yield* mintSession(testDb)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const response = yield* send(handler, { authorization: `Bearer ${key}` })
						assert.strictEqual(response.status, 202)
						const body = yield* Effect.promise(() => response.json()).pipe(
							Effect.map(Schema.decodeUnknownSync(Schema.Struct({ messageId: Schema.String }))),
						)
						assert.strictEqual(turns.length, 1)
						assert.strictEqual(turns[0]?.tenant.orgId, ORG)
						assert.strictEqual(turns[0]?.text, "hello")
						assert.strictEqual(body.messageId, turns[0]?.messageId)
					}),
				)
			}
			{
				// answers 400 to a message over the length cap and starts no turn
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []

				const key = yield* mintSession(testDb)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const auth = { authorization: `Bearer ${key}` }
						const tooLong = yield* send(
							handler,
							auth,
							Str.repeat(MAX_CHAT_SEND_TEXT_CHARS + 1)("x"),
						)
						assert.strictEqual(tooLong.status, 400)
						assert.strictEqual(turns.length, 0)
						const atCap = yield* send(handler, auth, Str.repeat(MAX_CHAT_SEND_TEXT_CHARS)("x"))
						assert.strictEqual(atCap.status, 202)
					}),
				)
			}
			{
				// refuses Maple's internal service token, even naming the session's org
				// The token is shared by every Maple Worker; accepting it here would open any org's chat.
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const response = yield* send(handler, {
							authorization: `Bearer maple_svc_${INTERNAL_TOKEN}`,
							"x-org-id": ORG,
						})
						assert.strictEqual(response.status, 401)
						assert.strictEqual(turns.length, 0)
					}),
				)
			}
			{
				// stamps a signed-in caller's turn as `app`
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []

				const key = yield* mintSession(testDb)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						yield* send(handler, { authorization: `Bearer ${key}` })
						assert.deepStrictEqual(turns[0]?.origin, { kind: "app" })
					}),
				)
			}
		}),
	)

	it.effect("hides a conversation that is not an investigation's, such as a connector thread", () =>
		Effect.gen(function* () {
			{
				// Any member of the org could otherwise drop a message into a channel thread and have the
				// answer metered as the connector, with nobody in the channel expecting it.
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []

				const key = yield* mintSession(testDb)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const response = yield* Effect.promise(() =>
							handler(
								new Request(
									`http://api.localhost/api/chat/sessions/${encodeURIComponent(
										connectorSessionId(ORG, connectorId, conversationKey),
									)}/messages`,
									{
										method: "POST",
										headers: {
											"content-type": "application/json",
											authorization: `Bearer ${key}`,
										},
										body: JSON.stringify({ text: "hello" }),
									},
								),
							),
						)
						assert.strictEqual(response.status, 404)
						assert.strictEqual(turns.length, 0)
					}),
				)
			}
			{
				// answers 401, never 500, to a credential nobody issued
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const unknownKey = yield* send(handler, {
							authorization: "Bearer maple_ak_not_a_key",
						})
						assert.strictEqual(unknownKey.status, 401)
						const anonymous = yield* send(handler, {})
						assert.strictEqual(anonymous.status, 401)
						assert.strictEqual(turns.length, 0)
					}),
				)
			}
			{
				// answers 503, not a sign-in prompt, while the auth provider is away
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []
				const authProviderAway = Layer.effect(
					AuthService,
					Effect.gen(function* () {
						const auth = yield* AuthService
						return {
							...auth,
							resolveTenant: () =>
								Effect.fail(
									new AuthorizationUnavailableError({
										message: "The auth provider is away",
									}),
								),
						}
					}),
				).pipe(Layer.provide(AuthService.layer))
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const response = yield* send(handler, { authorization: "Bearer aaa.bbb.ccc" })
						assert.strictEqual(response.status, 503)
						assert.strictEqual(turns.length, 0)
					}),
					authProviderAway,
				)
			}
		}),
	)

	/** A signed-in caller of the session's org on `role`, holding `permissions`. */
	const signedInAs = (role: string, permissions: Policy.Grants) =>
		Layer.effect(
			AuthService,
			Effect.gen(function* () {
				const auth = yield* AuthService
				return {
					...auth,
					resolveTenant: () =>
						Effect.succeed({
							orgId: ORG,
							userId: USER,
							roles: [Schema.decodeSync(RoleName)(role)],
							permissions,
							authMode: "clerk" as const,
						}),
				}
			}),
		).pipe(Layer.provide(AuthService.layer))
	const call = (handler: (request: Request) => Promise<Response>, method: string, path: string) =>
		Effect.promise(() =>
			handler(
				new Request(`http://api.localhost${SESSION_PATH}${path}`, {
					method,
					headers: { authorization: "Bearer aaa.bbb.ccc" },
				}),
			),
		)

	it.effect("lets an analyst read an investigation's thread but not drive or stop it", () =>
		Effect.gen(function* () {
			{
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const sent = yield* send(handler, { authorization: "Bearer aaa.bbb.ccc" })
						assert.strictEqual(sent.status, 403)
						assert.strictEqual(turns.length, 0)
						assert.strictEqual((yield* call(handler, "POST", "/abort")).status, 403)
						assert.strictEqual((yield* call(handler, "GET", "/history")).status, 200)
					}),
					signedInAs("org:analyst", Policy.grantsOf(["org:analyst"])),
				)
			}
			{
				// refuses a custom role without telemetry:read the thread's history and events
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						for (const path of ["/history", "/events"]) {
							const response = yield* call(handler, "GET", path)
							assert.strictEqual(response.status, 403)
							assert.include(
								yield* Effect.promise(() => response.text()),
								Policy.denialFor("telemetry:read").message,
							)
						}
						assert.strictEqual(
							(yield* send(handler, { authorization: "Bearer aaa.bbb.ccc" })).status,
							403,
						)
						assert.strictEqual(turns.length, 0)
					}),
					signedInAs("org:custom", ["ai:ask", "investigations:run"]),
				)
			}
			{
				// lets a custom role drive an investigation only when it may ask Maple AI and run investigations
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []
				const driver: Policy.Grants = ["telemetry:read", "ai:ask", "investigations:run"]

				yield* seedInvestigation(testDb)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const sent = yield* send(handler, { authorization: "Bearer aaa.bbb.ccc" })
						assert.strictEqual(sent.status, 403)
						assert.include(
							yield* Effect.promise(() => sent.text()),
							Policy.denialFor("investigations:run").message,
						)
					}),
					signedInAs("org:custom", ["telemetry:read", "ai:ask"]),
				)
				assert.strictEqual(turns.length, 0)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						assert.strictEqual(
							(yield* send(handler, { authorization: "Bearer aaa.bbb.ccc" })).status,
							202,
						)
					}),
					signedInAs("org:custom", driver),
				)
				// The turn runs with the caller's own permissions, not with what their role key grants.
				assert.deepStrictEqual(turns[0]?.tenant.permissions, driver)
			}
			{
				// hides another org's session as 404
				const testDb = freshDb()
				const turns: Array<BeginTurnInput> = []

				const key = yield* mintSession(testDb)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const response = yield* Effect.promise(() =>
							handler(
								new Request(
									`http://api.localhost/api/chat/sessions/${encodeURIComponent("org_other:inv-1")}/messages`,
									{
										method: "POST",
										headers: {
											"content-type": "application/json",
											authorization: `Bearer ${key}`,
										},
										body: JSON.stringify({ text: "hello" }),
									},
								),
							),
						)
						assert.strictEqual(response.status, 404)
						assert.strictEqual(turns.length, 0)
					}),
				)
			}
		}),
	)

	describe("history when the Durable Object call fails", () => {
		/** The Workers runtime marks a DO exception with these flags; the message is its own. */
		const doError = (message: string, flags: { retryable?: boolean; overloaded?: boolean }) =>
			Object.assign(new Error(message), flags)

		/** Stubs whose `history` rejects with `failures` in turn, then answers; counts the stubs made. */
		const failingHistory = (failures: ReadonlyArray<Error>) => {
			const state = { stubs: 0, calls: 0 }
			const stub = (): Partial<ChatSessionStub> => {
				state.stubs += 1
				return {
					...makeStub([]),
					history: () => {
						const failure = failures[state.calls]
						state.calls += 1
						return failure === undefined ? Promise.resolve([]) : Promise.reject(failure)
					},
				}
			}
			return { state, stub }
		}

		/** One `GET .../history` as an analyst, answered by `stub`'s sessions. */
		const readHistory = (stub: () => Partial<ChatSessionStub>) =>
			Effect.gen(function* () {
				const result = { status: 0, retryAfter: "", body: "" }
				const testDb = createTestDb(trackedDbs)
				yield* seedInvestigation(testDb)
				yield* withHandler(
					testDb,
					[],
					Effect.fnUntraced(function* (handler) {
						const response = yield* call(handler, "GET", "/history")
						result.status = response.status
						result.retryAfter = response.headers.get("retry-after") ?? ""
						result.body = yield* Effect.promise(() => response.text())
					}),
					signedInAs("org:analyst", Policy.grantsOf(["org:analyst"])),
					stub,
				)
				return result
			})

		it.effect("retries a reset the runtime marks retryable once, on a fresh stub", () => {
			const { state, stub } = failingHistory([
				doError("Durable Object reset because its code was updated.", { retryable: true }),
			])
			return Effect.gen(function* () {
				const response = yield* readHistory(stub)
				assert.strictEqual(response.status, 200)
				assert.strictEqual(state.calls, 2)
				assert.strictEqual(state.stubs, 2)
			})
		})
	})
})
import { afterEach, assert, describe, it } from "@effect/vitest";
import { InvestigationFreeformSubject, InvestigationId, OrgId, RoleName } from "@maple/domain/http";
import * as Policy from "@maple/domain/policy";
import { Clock, Effect, Layer, Schema } from "effect";
import { Env } from "@maple/backend/platform/Env";
import { Database } from "@maple/backend/platform/DatabaseLive";
import { cleanupTestDbs, createTestDb, type TestDb } from "@maple/backend/testing/test-pglite";
import { AuthService } from "@maple/backend/services/auth/AuthService";
import { ApiKeysService } from "@maple/backend/services/org/ApiKeysService";
import { Investigations } from "@maple/db/tables";

// Fork-only cases follow; the cases above are upstream's (apps/selfhost/PATCHES.md).
const trackedDbs: TestDb[] = []
afterEach(() => cleanupTestDbs(trackedDbs))
/** A real investigation row's id: the session id claims it, the seed makes the claim true. */
/** The row an `inv-` session id needs, so `resolveSession` finds a real investigation behind it. */
	Effect.gen(function* () {
		const database = yield* Database
		const now = yield* Clock.currentTimeMillis
		yield* database.execute((db) =>
			db.run(
				PG.insertInto(Investigations).values({
					id: Schema.decodeSync(InvestigationId)(INVESTIGATION_ID),
					orgId,
					status: "investigating",
					seededBy: "user",
					subjectJson: new InvestigationFreeformSubject({
						type: "freeform",
						title: "seed",
						prompt: "seed",
						contextRefs: [],
					}),
					createdAt: now,
					updatedAt: now,
				}),
			),
		)
	}).pipe(Effect.provide(testDb.layer))
/** A `ChatSession` Durable Object that records the turns it is asked to start. */
/**
 * The router over the services production gives it, and nothing else in the request context:
 * every service a handler needs has to have been captured while the router was built. This is
 * the shape that answered every chat request with "Service not found" until it was.
 */
	Effect.promise(() =>
		handler(
			new Request(`http://api.localhost${sessionPath}/messages`, {
				method: "POST",
				headers: { "content-type": "application/json", ...headers },
				body: JSON.stringify({ text }),
			}),
		),
	)
/** Mint a real key for the org so the API-key branch of the tenant resolver runs. */
	Effect.gen(function* () {
		const apiKeys = yield* ApiKeysService
		const created = yield* apiKeys.create(ORG, USER, { name: "chat-test", kind: "standard" })
		return created.secret
	}).pipe(
		Effect.provide(
			ApiKeysService.layer.pipe(
				Layer.provide(Layer.mergeAll(testDb.layer, Env.layer.pipe(Layer.provide(config)))),
			),
		),
	)
/**
 * A signed-in session for the session's org: the self-hosted root login, its default org.
 * Minted on the real clock, since the handler verifies the token's expiry against it.
 */
	Effect.promise(() =>
		Effect.runPromise(
			Effect.gen(function* () {
				const auth = yield* AuthService
				const login = yield* auth.loginSelfHosted("test-root-password").pipe(Effect.orDie)
				return login.token
			}).pipe(
				Effect.provide(
					AuthService.layer.pipe(
						Layer.provide(Layer.mergeAll(testDb.layer, Env.layer.pipe(Layer.provide(config)))),
					),
				),
			),
		),
	)
describe("ChatSessionsRouter", () => {
	it.effect("answers 404 to an investigation nobody created, and starts no turn", () => {
		// The blocker: a well-formed `<org>:inv-<uuid>` used to reach the session port, and the
		// self-host shim opens (creates!) that session's SQLite file on its first method call.
		const testDb = createTestDb(trackedDbs)
		const turns: Array<BeginTurnInput> = []
		const missing = Schema.decodeSync(InvestigationId)("00000000-0000-4000-8000-999999999999")
		return Effect.gen(function* () {
			yield* seedInvestigation(testDb) // a real investigation exists; the probed id is not it
			const key = yield* mintSession(testDb)
			yield* withHandler(
				testDb,
				turns,
				Effect.fnUntraced(function* (handler) {
					const auth = { authorization: `Bearer ${key}` }
					const path = `/api/chat/sessions/${encodeURIComponent(`${ORG}:inv-${missing}`)}`
					const history = yield* Effect.promise(() =>
						handler(new Request(`http://api.localhost${path}/history`, { headers: auth })),
					)
					assert.strictEqual(history.status, 404)
					const posted = yield* send(handler, auth, "hello", path)
					assert.strictEqual(posted.status, 404)
					assert.strictEqual(turns.length, 0)
				}),
			)
		})
	})
	it.effect("answers 404 to an inv- tab that is not an investigation id at all", () => {
		const testDb = createTestDb(trackedDbs)
		const turns: Array<BeginTurnInput> = []
		return Effect.gen(function* () {
			yield* seedInvestigation(testDb)
			const key = yield* mintSession(testDb)
			yield* withHandler(
				testDb,
				turns,
				Effect.fnUntraced(function* (handler) {
					const path = `/api/chat/sessions/${encodeURIComponent(`${ORG}:inv-not-a-uuid`)}`
					const history = yield* Effect.promise(() =>
						handler(
							new Request(`http://api.localhost${path}/history`, {
								headers: { authorization: `Bearer ${key}` },
							}),
						),
					)
					assert.strictEqual(history.status, 404)
					assert.strictEqual(turns.length, 0)
				}),
			)
		})
	})
	/** A signed-in caller of the session's org on `role`, holding `permissions`. */
	const signedInAs = (role: string, permissions: Policy.Grants) =>
		Layer.effect(
			AuthService,
			Effect.gen(function* () {
				const auth = yield* AuthService
				return {
					...auth,
					resolveTenant: () =>
						Effect.succeed({
							orgId: ORG,
							userId: USER,
							roles: [Schema.decodeSync(RoleName)(role)],
							permissions,
							authMode: "clerk" as const,
						}),
				}
			}),
		).pipe(Layer.provide(AuthService.layer))
	const call = (handler: (request: Request) => Promise<Response>, method: string, path: string) =>
		Effect.promise(() =>
			handler(
				new Request(`http://api.localhost${SESSION_PATH}${path}`, {
					method,
					headers: { authorization: "Bearer aaa.bbb.ccc" },
				}),
			),
		)
	it.effect("never opens another org's investigation under the caller's own prefix", () => {
		const testDb = createTestDb(trackedDbs)
		let opened = 0
		return Effect.gen(function* () {
			yield* seedInvestigation(testDb, Schema.decodeSync(OrgId)("org_other"))
			yield* withHandler(
				testDb,
				[],
				Effect.fnUntraced(function* (handler) {
					assert.strictEqual((yield* call(handler, "GET", "/history")).status, 404)
					assert.strictEqual(opened, 0)
				}),
				signedInAs("org:analyst", Policy.grantsOf(["org:analyst"])),
				() => {
					opened += 1
					return makeStub([])
				},
			)
		})
	})
	it.effect(
		"lets a custom role drive an investigation only when it may ask Maple AI and run investigations",
		() => {
			const testDb = createTestDb(trackedDbs)
			const turns: Array<BeginTurnInput> = []
			const driver: Policy.Grants = ["telemetry:read", "ai:ask", "investigations:run"]
			return Effect.gen(function* () {
				yield* seedInvestigation(testDb)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						const sent = yield* send(handler, { authorization: "Bearer aaa.bbb.ccc" })
						assert.strictEqual(sent.status, 403)
						assert.include(
							yield* Effect.promise(() => sent.text()),
							Policy.denialFor("investigations:run").message,
						)
					}),
					signedInAs("org:custom", ["telemetry:read", "ai:ask"]),
				)
				assert.strictEqual(turns.length, 0)
				yield* withHandler(
					testDb,
					turns,
					Effect.fnUntraced(function* (handler) {
						assert.strictEqual(
							(yield* send(handler, { authorization: "Bearer aaa.bbb.ccc" })).status,
							202,
						)
					}),
					signedInAs("org:custom", driver),
				)
				// The turn runs with the caller's own permissions, not with what their role key grants.
				assert.deepStrictEqual(turns[0]?.tenant.permissions, driver)
			})
		},
	)
	describe("history when the Durable Object call fails", () => {
		/** The Workers runtime marks a DO exception with these flags; the message is its own. */
		const doError = (message: string, flags: { retryable?: boolean; overloaded?: boolean }) =>
			Object.assign(new Error(message), flags)
		/** Stubs whose `history` rejects with `failures` in turn, then answers; counts the stubs made. */
		const failingHistory = (failures: ReadonlyArray<Error>) => {
			const state = { stubs: 0, calls: 0 }
			const stub = (): Partial<ChatSessionStub> => {
				state.stubs += 1
				return {
					...makeStub([]),
					history: () => {
						const failure = failures[state.calls]
						state.calls += 1
						return failure === undefined ? Promise.resolve([]) : Promise.reject(failure)
					},
				}
			}
			return { state, stub }
		}
		/** One `GET .../history` as an analyst, answered by `stub`'s sessions. */
		const readHistory = (stub: () => Partial<ChatSessionStub>) =>
			Effect.gen(function* () {
				const result = { status: 0, retryAfter: "", body: "" }
				const testDb = createTestDb(trackedDbs)
				yield* seedInvestigation(testDb)
				yield* withHandler(
					testDb,
					[],
					Effect.fnUntraced(function* (handler) {
						const response = yield* call(handler, "GET", "/history")
						result.status = response.status
						result.retryAfter = response.headers.get("retry-after") ?? ""
						result.body = yield* Effect.promise(() => response.text())
					}),
					signedInAs("org:analyst", Policy.grantsOf(["org:analyst"])),
					stub,
				)
				return result
			})
		it.effect(
			"answers 503 without retrying an overloaded object, and keeps the cause out of the body",
			() => {
				const { state, stub } = failingHistory([
					doError("Durable Object is overloaded. Too many requests queued.", {
						retryable: true,
						overloaded: true,
					}),
				])
				return Effect.gen(function* () {
					const response = yield* readHistory(stub)
					assert.strictEqual(response.status, 503)
					assert.strictEqual(response.retryAfter, "1")
					assert.strictEqual(state.calls, 1)
					assert.notInclude(response.body, "overloaded")
				})
			},
		)
	})
})
