// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/** NevrLabs selfhost (PATCHES #5): the self-hosted Members table, drawn from the users list. */
import type { Html } from "effect/ui/html"
import { initialsFrom } from "@maple/ui/lib/initials"
import { cn } from "@maple/ui/lib/utils"
import type { LoadFailure } from "@maple/views/data/load-failure"
import { Badge, AvatarFallback } from "@maple/views/kit/Display"
import { Button } from "@maple/views/kit/Button"
import { Skeleton } from "@maple/views/kit/Skeleton"
import { HStack } from "@maple/views/kit/Stack"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@maple/views/kit/Table"
import { TruncatedText } from "@maple/views/kit/TruncatedText"
import { Typography } from "@maple/views/kit/Typography"
import { warmAvatarTone } from "@maple/views/kit/avatar-tone"
import { Array as Arr, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { ListRelativeTime } from "../../../kit/RelativeTime"
import { AdminOnlyNote, SectionNote, SettingsSection, SettingsSections } from "../../../kit/SettingsSection"
import {
	SelfhostMembersMessage,
	type SelfhostMembersModel,
	type SelfhostMembersProps,
	type UserAction,
	type UserRow,
	type UsersList,
} from "./SelfhostMembersTab"

type H = Html.H<SelfhostMembersMessage>

export const SELFHOST_MEMBERS_DESCRIPTION =
	"People who signed in through your identity provider. Roles are managed in your identity provider."

const COLUMN = { role: "w-24", seen: "w-32", idp: "w-44", actions: "w-72" } as const

const labelOf = (user: UserRow): string => user.name ?? user.email ?? user.sub

const parsedHost = Option.liftThrowable((url: string) => new URL(url).host)

const hostOf = (url: string | null): string =>
	url === null ? "—" : (Option.getOrNull(parsedHost(url)) ?? url)

const ActionButton = (h: H, model: SelfhostMembersModel, user: UserRow, action: UserAction, text: string) =>
	Button(
		h,
		{
			size: "xs",
			variant: action === "disable" ? "destructive-outline" : "outline",
			isLoading: model.pending?.sub === user.sub && model.pending.action === action,
			isDisabled: model.pending !== null,
		},
		[text],
	)
		.attr("data-user-action", action)
		.on("click", SelfhostMembersMessage.ClickedAction({ sub: user.sub, action, label: labelOf(user) }))

const ActionsCell = (h: H, model: SelfhostMembersModel, user: UserRow, you: string) => {
	const note = user.isBreakGlass ? "Break-glass · always on" : user.sub === you ? "You" : null
	return TableCell(h, "text-right").children(
		note !== null
			? Typography(h, { size: "2xs", tone: "muted" }).children(note)
			: HStack(h, { gap: "1.5", justify: "end" }).children(
					...(user.disabled
						? [ActionButton(h, model, user, "enable", "Enable")]
						: [
								ActionButton(h, model, user, "sign-out", "Sign out everywhere"),
								ActionButton(h, model, user, "disable", "Disable"),
							]),
				),
	)
}

const UserTableRow = (
	h: H,
	model: SelfhostMembersModel,
	props: SelfhostMembersProps,
	user: UserRow,
	you: string,
) =>
	TableRow(h, cn(user.disabled && "opacity-70"))
		.key(user.sub)
		.attr("data-user-row", user.sub)
		.children(
			TableCell(h).children(
				HStack(h, { gap: "3", className: "min-w-0" }).children(
					AvatarFallback(
						h,
						{
							className: "size-6 shrink-0",
							fallbackClassName: `font-medium ${warmAvatarTone(labelOf(user))}`,
						},
						user.isBreakGlass ? "RT" : initialsFrom(labelOf(user)),
					),
					h.div.class("min-w-0").children(
						HStack(h, { className: "min-w-0" }).children(
							TruncatedText(h, { text: labelOf(user), className: "text-xs font-medium" }),
							user.disabled &&
								Badge(h, { variant: "crit", className: "ml-2 shrink-0" })
									.attr("data-user-disabled", "")
									.children("Disabled"),
						),
						TruncatedText(h, {
							text: user.isBreakGlass ? "root password" : (user.email ?? user.sub),
							className: "text-xs text-muted-foreground",
						}),
					),
				),
			),
			TableCell(h, COLUMN.role).children(
				Badge(h, { variant: user.role === "admin" ? "live-outline" : "outline", mono: true })
					.attr("data-user-role", user.role)
					.children(user.role),
			),
			TableCell(h, cn(COLUMN.seen, "text-xs text-muted-foreground")).children(
				user.lastSeen === null
					? "—"
					: ListRelativeTime(h, {
							value: user.lastSeen,
							nowMs: props.nowMs,
							timeZone: props.timeZone,
						}),
			),
			TableCell(h, cn(COLUMN.idp, "truncate font-mono text-2xs text-muted-foreground")).children(
				user.isBreakGlass ? "Maple" : hostOf(user.idp),
			),
			ActionsCell(h, model, user, you),
		)

const SkeletonRows = (h: H) =>
	Arr.map([0, 1, 2], (index) =>
		TableRow(h)
			.key(`skeleton-${index}`)
			.children(
				TableCell(h).children(Skeleton(h, { className: "h-4 w-48" })),
				TableCell(h).children(Skeleton(h, { className: "h-4 w-12" })),
				TableCell(h).children(Skeleton(h, { className: "h-3 w-16" })),
				TableCell(h).children(Skeleton(h, { className: "h-3 w-28" })),
				TableCell(h).children(Skeleton(h, { className: "ml-auto h-6 w-40" })),
			),
	)

const ROLES_NOTE =
	"Roles are managed in your identity provider: grant maple-admin or maple-viewer there. Disable stops a person at once (and on their next sign-in); Sign out everywhere ends their current sessions only."

export const selfhostMembersView = (
	h: H,
	model: SelfhostMembersModel,
	props: SelfhostMembersProps,
	users: AsyncResult.AsyncResult<UsersList, LoadFailure>,
) => {
	if (!props.isAdmin)
		return SettingsSections(h, [
			AdminOnlyNote(h, [
				"Only admins can see and manage Maple users. Roles are managed in your identity provider.",
			]),
		])
	const list = AsyncResult.isSuccess(users) ? users.value : null
	const failure =
		AsyncResult.isFailure(users) && list === null ? Option.getOrNull(AsyncResult.error(users)) : null
	return SettingsSections(h, [
		SettingsSection(
			h,
			{ id: "settings-selfhost-members", title: "Members", isLead: true, padded: false },
			[
				Table(h, { className: "min-w-4xl table-fixed" }).children(
					TableHeader(h).children(
						TableRow(h).children(
							TableHead(h, ["Member"]),
							TableHead(h, ["Role"], COLUMN.role),
							TableHead(h, ["Last seen"], COLUMN.seen),
							TableHead(h, ["Identity provider"], COLUMN.idp),
							TableHead(h, [h.span.class("sr-only").children("Actions")], COLUMN.actions),
						),
					),
					TableBody(h).children(
						...(list === null && failure === null ? SkeletonRows(h) : []),
						...Arr.map(list?.users ?? [], (user) =>
							UserTableRow(h, model, props, user, list?.you ?? ""),
						),
					),
				),
				...(failure === null
					? []
					: [
							HStack(h, { gap: "3", justify: "between", className: "px-4 py-3" }).children(
								SectionNote(h, failure.message),
								Button(h, { size: "xs", variant: "outline" }, ["Try again"]).on(
									"click",
									SelfhostMembersMessage.ClickedRetry(),
								),
							),
						]),
			],
		),
		AdminOnlyNote(h, [ROLES_NOTE]),
	])
}
