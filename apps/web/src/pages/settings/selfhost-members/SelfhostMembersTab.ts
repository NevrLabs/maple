// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/**
 * NevrLabs selfhost (PATCHES #5): Settings > Members on a self-hosted deployment, the people who signed in
 * through the OIDC provider (`selfhost_users`), read and revoked through `/api/selfhost/users`. No invites:
 * the identity provider owns who exists and which role they hold.
 */
import { Command, Query, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { LoadFailure, toLoadFailure } from "@maple/views/data/load-failure"
import { Effect, Layer, Option, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientError, HttpClientRequest } from "effect/http"
import { apiBaseUrl } from "../../../platform/api-base-url"
import { readSessionToken } from "../../../platform/auth-api"
import { ShowToast } from "../../../app-requests"
import { selfhostMembersView } from "./view"

export const UserRow = Schema.Struct({
	sub: Schema.String,
	email: Schema.NullOr(Schema.String),
	name: Schema.NullOr(Schema.String),
	idp: Schema.NullOr(Schema.String),
	role: Schema.Literals(["admin", "viewer"]),
	firstSeen: Schema.NullOr(Schema.String),
	lastSeen: Schema.NullOr(Schema.String),
	disabled: Schema.Boolean,
	sessionsValidAfter: Schema.NullOr(Schema.String),
	isBreakGlass: Schema.Boolean,
})
export type UserRow = typeof UserRow.Type

export const UsersList = Schema.Struct({ users: Schema.Array(UserRow), you: Schema.String })
export type UsersList = typeof UsersList.Type

export const UserAction = Schema.Literals(["disable", "enable", "sign-out"])
export type UserAction = typeof UserAction.Type

/** An untraced call with the tab's session bearer: these fork-only endpoints are not in the typed HttpApi. */
const call = <A>(method: "GET" | "POST", path: string, schema: Schema.Codec<A, unknown>) =>
	Effect.gen(function* () {
		const token = yield* Effect.map(
			readSessionToken,
			Option.getOrElse(() => ""),
		)
		const response = yield* HttpClient.execute(
			HttpClientRequest.make(method)(`${apiBaseUrl}${path}`).pipe(HttpClientRequest.bearerToken(token)),
		)
		const body = yield* response.json
		if (response.status < 200 || response.status >= 300) return yield* Effect.fail(body)
		return yield* Schema.decodeEffect(schema)(body)
	}).pipe(
		Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
		// A dropped call or an unreadable answer reads as its raw cause: the generic failure sentence.
		Effect.mapError((error) =>
			toLoadFailure(HttpClientError.isHttpClientError(error) ? error.reason.cause : error),
		),
	)

export const SelfhostUsersTag = Query.Tag("selfhostUsers")

/** `GET /api/selfhost/users`: small, read on every visit (revocations may have happened elsewhere). */
export class ListSelfhostUsers extends Query.Service<ListSelfhostUsers>()("maple/ListSelfhostUsers", {
	args: {},
	success: UsersList,
	error: LoadFailure,
	staleTime: "0 seconds",
	tags: [SelfhostUsersTag],
}) {
	static readonly layer = this.toLayer(() => call("GET", "/api/selfhost/users", UsersList)).pipe(
		Layer.provide(FetchHttpClient.layer),
	)
}

/** Try again: the list refetches. */
export class RetrySelfhostUsers extends Command.Service<RetrySelfhostUsers>()("selfhost-members/Retry", {
	invalidates: () => [SelfhostUsersTag],
}) {
	static readonly layer = this.toLayer(() => Effect.void)
}

export const SelfhostMembersMessage = UiSchema.TaggedEnum({
	ClickedRetry: {},
	ClickedAction: { sub: Schema.String, action: UserAction, label: Schema.String },
	SucceededAction: { action: UserAction, label: Schema.String },
	FailedAction: { failure: LoadFailure },
})
export type SelfhostMembersMessage = typeof SelfhostMembersMessage.Type

/** `POST /api/selfhost/users/:sub/{disable,enable,sign-out}`. */
export class RunSelfhostUserAction extends Command.Service<RunSelfhostUserAction>()(
	"selfhost-members/RunAction",
	{
		args: { sub: Schema.String, action: UserAction, label: Schema.String },
		success: SelfhostMembersMessage,
		invalidates: () => [SelfhostUsersTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.map(
			Effect.service(HttpClient.HttpClient),
			(client) =>
				({ sub, action, label }) =>
					call("POST", `/api/selfhost/users/${encodeURIComponent(sub)}/${action}`, UserRow).pipe(
						Effect.provideService(HttpClient.HttpClient, client),
						Effect.match({
							onSuccess: () => SelfhostMembersMessage.SucceededAction({ action, label }),
							onFailure: (failure) => SelfhostMembersMessage.FailedAction({ failure }),
						}),
					),
		),
	).pipe(Layer.provide(FetchHttpClient.layer))
}

export const SelfhostMembersProps = Schema.Struct({
	/** Admins list and revoke; a viewer reads the note only. */
	isAdmin: Schema.Boolean,
	nowMs: Schema.Number,
	timeZone: Schema.String,
})
export type SelfhostMembersProps = typeof SelfhostMembersProps.Type

export const SelfhostMembersModel = Schema.Struct({
	/** The row a write is in flight for, and which write. */
	pending: Schema.NullOr(Schema.Struct({ sub: Schema.String, action: UserAction })),
})
export type SelfhostMembersModel = typeof SelfhostMembersModel.Type

const said = {
	disable: (label) => `${label} is disabled and signed out everywhere.`,
	enable: (label) => `${label} can sign in again.`,
	"sign-out": (label) => `${label} is signed out everywhere.`,
} satisfies Record<UserAction, (label: string) => string>

export const SelfhostMembersDef = Html.component({
	name: "SelfhostMembersTab",
	props: SelfhostMembersProps,
	model: SelfhostMembersModel,
	message: SelfhostMembersMessage,
	queries: {
		users: { query: ListSelfhostUsers, args: ({ props }) => (props.isAdmin ? {} : undefined) },
	},
})

type Impl = Parameters<typeof SelfhostMembersDef.make>[0]

const update: Impl["update"] = {
	ClickedRetry: ($) => $.run(RetrySelfhostUsers.make()),
	ClickedAction: ($, { sub, action, label }) =>
		$.model.pending !== null
			? $.model
			: $.evolve({ pending: { sub, action } }).run(RunSelfhostUserAction.make({ sub, action, label })),
	SucceededAction: ($, { action, label }) =>
		$.evolve({ pending: null }).run(
			ShowToast.make({ type: "success", title: said[action](label), description: "" }),
		),
	FailedAction: ($, { failure }) =>
		$.evolve({ pending: null }).run(
			ShowToast.make({
				type: "error",
				title: "Couldn't update the member",
				description: failure.message,
			}),
		),
}

export const SelfhostMembersTab = SelfhostMembersDef.make({
	init: () => ({ pending: null }),
	update,
	view: (h, model) => selfhostMembersView(h, model, h.props, h.queries.users),
})

export const selfhostMembersLayers = [
	ListSelfhostUsers.layer,
	RunSelfhostUserAction.layer,
	RetrySelfhostUsers.layer,
] as const
