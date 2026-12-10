// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/** The users pages on fixture data, for their tests and lab entries: no API, no writes. */
import type { LoadFailure } from "@maple/views/data/load-failure"
import type { SignalPresences } from "@maple/views/data/signal-presence"
import { Effect } from "effect"
import { DESKTOP_MEDIA, fixtureNativeContext } from "../../context"
import { USERS_TIME_ZONE } from "./fixture-week"

/** One read's answer for its args; `Effect.never` is a read still out. */
type Answer<Args, A> = (args: Args) => Effect.Effect<A, LoadFailure>

/** Never answers: the page stays loading. */
export const pending =
	<Args, A>(): Answer<Args, A> =>
	() =>
		Effect.never
export type UsersListAnswers = Readonly<{
	users: Answer<ListUsersArgs, UsersPage>
	groups: Answer<ListUserGroupsArgs, UsersGroupsPage>
	facets: Answer<Readonly<{ namespaces: ReadonlyArray<string> }>, UsersFacetsData>
	presence: Answer<{ readonly orgId: string }, SignalPresences>
	/** The analytics view's reads; still out when a state does not answer them. */
	activity?: Answer<UsersActivityArgs, UsersActivityData> | undefined
	retention?: Answer<UsersRetentionArgs, UsersRetentionData> | undefined
	lifecycle?: Answer<UsersLifecycleArgs, UsersLifecycleData> | undefined
	scopes?: Answer<FacetsArgs, UsersScopesData> | undefined
}>

/** The detail page's props for `userId` on `search`. */
export const userDetailFixtureProps = (
	orgId: string,
	userId: string,
	search: Readonly<Record<string, unknown>> & object,
	pinnedNamespace: string | null = null,
) => ({
	userId,
	search,
	context: { ...fixtureNativeContext({ orgId, timeZone: USERS_TIME_ZONE }), pinnedNamespace },
	media: DESKTOP_MEDIA,
})
