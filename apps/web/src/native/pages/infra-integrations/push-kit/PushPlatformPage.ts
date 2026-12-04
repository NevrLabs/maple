// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/**
 * NevrLabs selfhost: the shell the push platforms' pages share (`/infra/proxmox`, `/infra/atlas`,
 * `/infra/postgres`): one snapshot read, polled every 30 s, a failed refresh keeping the last snapshot up.
 */
import { Subscription, UiSchema, type View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { LoadFailure } from "@maple/views/data/load-failure"
import { ErrorState } from "@maple/views/kit/ErrorState"
import { Duration, Stream } from "effect"
import type { AsyncResult } from "effect/reactivity"
import { pollTicks } from "../../../../data/poll"
import { DashboardPage } from "../../../kit/DashboardPage"
import { RefreshPushPlatforms } from "../../../queries/push-platforms"
import { failureOf, valueOf } from "../../infra/kit/results"

const REFRESH = Duration.seconds(30)

export const PushPlatformMessage = UiSchema.TaggedEnum({
	TickedRefresh: {},
	ClickedRetry: {},
})
export type PushPlatformMessage = typeof PushPlatformMessage.Type

/** What the page shows: `data-<slug>-state` carries it for tests and the lab. */
export type Shown = "loading" | "empty" | "live" | "error"

export type PushPlatformPage<S, M> = Readonly<{
	slug: string
	title: string
	description: string
	/** The header line once a snapshot is in. */
	describe: (data: S) => string
	isEmpty: (data: S) => boolean
	body: (h: Html.H<M>, data: S) => ReadonlyArray<View.Content<M>>
	loading: (h: Html.H<M>) => ReadonlyArray<View.Content<M>>
	empty: (h: Html.H<M>) => ReadonlyArray<View.Content<M>>
	actions?: ((h: Html.H<M>, data: S) => View.Content<M>) | undefined
	onRetry: M
}>

/** The last snapshot, kept through a failed refresh. */
const shownOf = <S>(result: AsyncResult.AsyncResult<S, LoadFailure>) => {
	const data = valueOf(result)
	if (data !== null) return { _tag: "data", data } as const
	const failure = failureOf(result)
	return failure === null ? ({ _tag: "loading" } as const) : ({ _tag: "error", failure } as const)
}

/** The page around its snapshot. */
export const PushPlatformView = <S, M>(
	h: Html.H<M>,
	page: PushPlatformPage<S, M>,
	result: AsyncResult.AsyncResult<S, LoadFailure>,
) => {
	const shown = shownOf(result)
	const state: Shown = shown._tag === "data" ? (page.isEmpty(shown.data) ? "empty" : "live") : shown._tag
	const body =
		shown._tag === "loading"
			? page.loading(h)
			: shown._tag === "error"
				? [
						ErrorState(h, {
							failure: shown.failure,
							title: `Couldn't load ${page.title} metrics`,
							onRetry: page.onRetry,
						}),
					]
				: state === "empty"
					? page.empty(h)
					: page.body(h, shown.data)
	return DashboardPage(
		h,
		{
			gap: "lg",
			title: page.title,
			description: shown._tag === "data" ? page.describe(shown.data) : page.description,
			actions:
				shown._tag === "data" && page.actions !== undefined ? page.actions(h, shown.data) : undefined,
		},
		[h.div.attrs({ class: "flex flex-col gap-8", [`data-${page.slug}-state`]: state }).children(...body)],
	)
}

/** The 30 s poll: the snapshot read re-runs on each tick (skipped while the tab is hidden). */
export const pushPlatformPoll = <M>(slug: string, onTick: M) =>
	Subscription.make(`${slug}-refresh`, "on", () => Stream.map(pollTicks(REFRESH), () => onTick))

/** Both the tick and Try again re-read the snapshot. */
export const refreshSnapshot = RefreshPushPlatforms.make({})
