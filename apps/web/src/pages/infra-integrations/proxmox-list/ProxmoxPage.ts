// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
import { Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import type { View } from "effect/ui"
import { EMPTY_VALUE, formatBytes, formatLoad, formatPercent, formatUptime } from "@maple/ui/lib/format"
import { TONE_TEXT } from "@maple/ui/lib/tone"
import type { Tone } from "@maple/ui/lib/tone"
import { cn } from "@maple/ui/lib/utils"
import { Badge } from "@maple/views/kit/Display"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@maple/views/kit/Empty"
import { Icon } from "@maple/views/kit/Icon"
import { Meter } from "@maple/views/kit/Meter"
import { MiniBars } from "@maple/views/kit/MiniBars"
import { Pressable } from "@maple/views/kit/Pressable"
import { SegmentedSelect } from "@maple/views/kit/SegmentedSelect"
import { Skeleton } from "@maple/views/kit/Skeleton"
import { HStack, VStack } from "@maple/views/kit/Stack"
import { StatusDot } from "@maple/views/kit/StatusDot"
import { Typography } from "@maple/views/kit/Typography"
import { Array as Arr, DateTime, Number as Num, Option, Order, Schema, String as Str } from "effect"
import { AppRoute, hrefOf } from "../../../route"
import { InfraProxmoxSearch } from "../../../route/search"
import { appRequestsLayer, Navigate } from "../../../app-requests"
import { reportSource } from "../../../chrome"
import { nativePageProps } from "../../../context"
import { ColumnHead, DataTable, DataTableEmpty, SkeletonRows } from "../../../kit/DataTable"
import { FleetBand, FleetBandLoading, SearchToolbar } from "../../../kit/InfraListParts"
import { MeterRows, MetaLine, SeverityDot } from "../../../kit/InfraRowParts"
import { SectionHeading } from "../../../kit/SectionHeading"
import { StatRail, StatRailItem, StatRailLoading } from "../../../kit/StatRail"
import { BAR_FILL, SPARK_COLOR } from "../../../kit/severity-tokens"
import { SILENT_AFTER_MS, storageKey } from "../model/proxmox/data"
import {
	GuestScope,
	type ProxmoxBackup,
	type ProxmoxGuest,
	type ProxmoxNode,
	type ProxmoxSnapshot,
	type ProxmoxStorage,
	type ProxmoxViewState,
	Tab,
	TAB_LABEL,
	TABS,
} from "../model/proxmox/model"
import { ReadProxmoxSnapshot, RefreshPushPlatforms } from "../../../queries/push-platforms"
import { formatBusyCores, formatBytesOfAllocatable, severityLevel } from "../../infra/kit/format"
import { DATA_TABLE_ROW } from "../push-kit/parts"
import {
	type PushPlatformPage,
	PushPlatformView,
	pushPlatformPoll,
	refreshSnapshot,
} from "../push-kit/PushPlatformPage"

// Pulse (rcourtman/Pulse) anatomy in Maple's kit: dense node cards with CPU/MEM/DISK bars, one guest
// table with status dots and inline bars, storage bars, and backups by guest. Shared by `/infra/proxmox`
// (live ClickHouse snapshot) and the `/lab/proxmox` mockup (fixture); every piece is an existing Maple
// primitive. The page owns its Messages: the parts take `ProxmoxActions` to build them.

export type ProxmoxActions<M> = Readonly<{
	tab: (tab: Tab) => M
	query: (value: string) => M
	scope: (scope: GuestScope | undefined) => M
	node: (node: string) => M
}>

type Ctx<M> = Readonly<{ h: Html.H<M>; actions: ProxmoxActions<M> }>

const nowOf = (data: ProxmoxSnapshot) => data.capturedAtMs
export const isSilent = (node: ProxmoxNode, nowMs: number) =>
	Num.subtract(nowMs, node.lastSeenMs) > SILENT_AFTER_MS
const ratio = (used: number, total: number) => (total > 0 ? Num.divideUnsafe(used, total) : Number.NaN)
/** Used memory without the ZFS ARC. The two are sampled apart, so the ARC can read as more than the total used. */
const memInUse = (node: ProxmoxNode) => Num.ReducerMax.combine(Num.subtract(node.memUsed, node.arc), 0)
const memFraction = (node: ProxmoxNode) => ratio(memInUse(node), node.memTotal)
const toneOf = (fraction: number): Tone => {
	const level = severityLevel(fraction)
	return level === "ok" ? "ok" : level
}

/** A guest's shown state: its last sample is stale when its node stopped reporting, so it is unknown, not running. */
export type GuestState = "running" | "stopped" | "unknown"
export const silentNodes = (data: ProxmoxSnapshot): ReadonlySet<string> =>
	new Set(
		Arr.map(
			Arr.filter(data.nodes, (node) => isSilent(node, nowOf(data))),
			(node) => node.name,
		),
	)
/** A node-local store whose node stopped reporting: its figures are the last ones known. */
const isStaleStore = (store: ProxmoxStorage, silent: ReadonlySet<string>) =>
	!store.shared && store.nodes.length > 0 && Arr.every(store.nodes, (node) => silent.has(node))
export const guestState = (guest: ProxmoxGuest, silent: ReadonlySet<string>): GuestState =>
	silent.has(guest.node) ? "unknown" : guest.status

/** Ages: minutes, then hours up to 48h (so they read against the 36h backup threshold), then days. */
export const formatAge = (ms: number): string => {
	const minutes = Math.floor(Num.divideUnsafe(ms, 60_000))
	if (minutes < 60) return `${Num.ReducerMax.combine(minutes, 1)}m`
	const hours = Math.floor(Num.divideUnsafe(minutes, 60))
	if (hours < 48) return `${hours}h`
	return `${Math.floor(Num.divideUnsafe(hours, 24))}d`
}

/** Compact byte rate for the dense guest table, unit included: `782 B/s`, `650 KB/s`, `1.6 MB/s` (decimal). */
const compactRate = (bytesPerSecond: number): string => {
	const units = ["B/s", "KB/s", "MB/s", "GB/s"]
	let value = bytesPerSecond
	let unit = 0
	while (value >= 1000 && unit < Num.decrement(units.length)) {
		value = Num.divideUnsafe(value, 1000)
		unit = Num.increment(unit)
	}
	return `${value >= 100 || unit === 0 ? Num.round(value, 0) : value.toFixed(1)} ${units[unit]}`
}

/**
 * One step up from `text-muted-foreground` for captions, VMIDs, heads and dimmed rows: on dark the muted
 * token was too faint at these sizes (review item 8). Applied per element, not as a page-wide override.
 */
const CAPTION = "text-foreground-soft"

// ── Node cards ────────────────────────────────────────────────────────────────

const nodeCard = <M>(
	{ h, actions }: Ctx<M>,
	node: ProxmoxNode,
	state: ProxmoxViewState,
	data: ProxmoxSnapshot,
) => {
	const now = nowOf(data)
	const silent = isSilent(node, now)
	const guests = Arr.filter(data.guests, (guest) => guest.node === node.name)
	const running = Arr.filter(guests, (guest) => guest.status === "running").length
	const isSelected = state.nodeFilter === node.name
	return Pressable(h, {
		className: cn(
			"flex min-w-0 flex-col gap-3 rounded-md border bg-card p-4 text-left",
			"hover:bg-surface-sunken active:bg-surface-sunken",
			isSelected && "border-primary ring-1 ring-primary",
			silent && "border-severity-error/50",
		),
	})
		.attrs({
			"data-proxmox-node": node.name,
			"data-proxmox-node-state": silent ? "offline" : "online",
			"aria-pressed": isSelected ? "true" : "false",
		})
		.key(node.name)
		.on("click", actions.node(node.name))
		.children(
			HStack(h, { gap: "2", justify: "between" }).children(
				HStack(h, { gap: "2", shrink: true }).children(
					silent
						? StatusDot(h, { tone: "crit", size: "lg" }).attrs({
								"aria-hidden": "false",
								"aria-label": "offline",
							})
						: SeverityDot(h, { status: "active", size: "md" }),
					Typography(h, {
						size: "sm",
						tone: silent ? "soft" : "foreground",
						weight: "medium",
						mono: true,
						truncate: true,
					}).children(node.name),
				),
				silent
					? Badge(h, { variant: "crit", size: "xs", mono: true })
							.attrs({ "data-proxmox-offline-badge": "" })
							.children(`OFFLINE · ${formatAge(Num.subtract(now, node.lastSeenMs))} ago`)
					: Typography(h, { size: "2xs", tone: "soft", mono: true }).children(
							`up ${formatUptime(node.uptime)}`,
						),
			), // Offline: the last values are frozen, not current. Grey them so nothing reads as healthy.
			h.div
				.attrs({
					class: cn(silent && "opacity-50 grayscale"),
					title: silent ? "Last values before the node stopped reporting" : undefined,
				})
				.children(
					MeterRows(
						h,
						[
							{
								label: "CPU",
								fraction: node.cpu,
								// No core count or memory bytes collected: the bar and percent stand alone, no "0".
								detail: formatBusyCores(node.cpu, node.cpus),
							},
							{
								label: "MEM",
								fraction: memFraction(node),
								// ZFS ARC is reclaimable cache: the bar and the figure both leave it out. Presence is the raw
								// used bytes: with nothing but ARC in use the figure is a real "0 B / total", not a missing one.
								detail:
									node.memUsed > 0
										? formatBytesOfAllocatable(memInUse(node), node.memTotal)
										: undefined,
							},
							// A size was collected: an empty swap is a real "0 B / 8.0 GB".
							{
								label: "DSK",
								fraction: ratio(node.rootUsed, node.rootTotal),
								detail:
									node.rootTotal > 0
										? formatBytesOfAllocatable(node.rootUsed, node.rootTotal)
										: undefined,
							},
							{
								label: "SWP",
								fraction: ratio(node.swapUsed, node.swapTotal),
								detail:
									node.swapTotal > 0
										? formatBytesOfAllocatable(node.swapUsed, node.swapTotal)
										: undefined,
							},
							// A node without capacity metrics keeps the lane: its bars match the other cards'.
						],
						{ figureLane: true },
					),
				),
			HStack(h, {
				gap: "3",
				justify: "between",
				className: cn(silent && "opacity-50 grayscale"),
			}).children(
				Typography(h, {
					size: "3xs",
					tone: "soft",
					mono: true,
					className: "uppercase tracking-caption",
				}).children("CPU · 1h"),
				MiniBars(h, {
					values: node.cpuSpark,
					color: silent ? "var(--muted-foreground)" : SPARK_COLOR[toneOf(node.cpu)],
					className: "h-5 w-40 shrink-0",
					label: `${node.name} CPU, last hour`,
				}),
			), // Footer on its own row: specs left, guest count right — never truncated (review item 7).
			HStack(h, {
				gap: "3",
				justify: "between",
				className: cn("border-t border-border-subtle pt-2 text-2xs", CAPTION),
			}).children(
				Typography(h, { mono: true, truncate: true, className: "min-w-0" }).children(
					`${node.cpus} cores · load ${formatLoad(node.load1)}`,
				),
				Typography(h, { mono: true, className: "shrink-0 whitespace-nowrap" })
					.attrs({ "data-proxmox-node-guests": "" })
					.children(
						silent
							? `${guests.length} guests · unknown`
							: `${running}/${guests.length} guests running`,
					),
			),
		)
}

const nodeCardSkeleton = <M>(h: Html.H<M>, key: number) =>
	VStack(h, { gap: "3", className: "min-w-0 rounded-md border bg-card p-4" })
		.key(String(key))
		.children(
			Skeleton(h, { className: "h-4 w-32" }),
			Skeleton(h, { className: "h-14 w-full" }),
			Skeleton(h, { className: "h-3 w-48" }),
		)

// ── Cluster rail ──────────────────────────────────────────────────────────────

const clusterRail = <M>(h: Html.H<M>, data: ProxmoxSnapshot) => {
	const now = nowOf(data)
	const live = Arr.filter(data.nodes, (node) => !isSilent(node, now))
	const down = Arr.map(
		Arr.filter(data.nodes, (node) => isSilent(node, now)),
		(node) => node.name,
	)
	const cpus = Arr.reduce(live, 0, (sum, node) => Num.sum(sum, node.cpus))
	const cpuUsed = Arr.reduce(live, 0, (sum, node) => Num.sum(sum, Num.multiply(node.cpu, node.cpus)))
	const memUsed = Arr.reduce(live, 0, (sum, node) => Num.sum(sum, memInUse(node)))
	const memTotal = Arr.reduce(live, 0, (sum, node) => Num.sum(sum, node.memTotal))
	const silent = silentNodes(data)
	const fullest = Option.getOrUndefined(
		Arr.findFirst(data.storage, (store) => !isStaleStore(store, silent)),
	)
	const fullestFraction = fullest === undefined ? Number.NaN : ratio(fullest.used, fullest.total)
	return StatRail(h, { columns: 4 }).children(
		StatRailItem(h, {
			eyebrow: "Nodes",
			value: `${live.length}/${data.nodes.length}`,
			valueClassName: down.length === 0 ? undefined : TONE_TEXT.crit,
			subline: down.length === 0 ? "all reporting" : `${Arr.join(down, ", ")} not reporting`,
			tone: live.length === data.nodes.length ? "ok" : "crit",
		}),
		StatRailItem(h, {
			eyebrow: "Cluster CPU",
			value: formatPercent(ratio(cpuUsed, cpus)),
			subline: `${cpus} vCPU across live nodes`,
			tone: toneOf(ratio(cpuUsed, cpus)),
		}),
		StatRailItem(h, {
			eyebrow: "Cluster memory",
			value: formatPercent(ratio(memUsed, memTotal)),
			subline: `${formatBytes(memUsed)} of ${formatBytes(memTotal)}, ZFS ARC excluded`,
			tone: toneOf(ratio(memUsed, memTotal)),
		}),
		StatRailItem(h, {
			eyebrow: "Fullest storage",
			value: formatPercent(fullestFraction),
			subline:
				fullest === undefined
					? "no storage"
					: `${storageLabel(fullest)} · ${formatBytes(Num.subtract(fullest.total, fullest.used))} free`,
			tone: toneOf(fullestFraction),
		}),
	)
}

// ── Guest table ───────────────────────────────────────────────────────────────

const GUEST_COLS = {
	name: "w-0 flex-1 min-w-48",
	node: "w-28 shrink-0",
	bar: "w-20 shrink-0",
	io: "w-36 shrink-0 hidden xl:flex",
	uptime: "w-20 shrink-0",
} as const

/**
 * One bar per column, label-less (the column head names it): every row is one line, like Pulse. An idle guest under
 * 0.01% reads `0%`: the kit's `<0.01%` is one character too wide for the meter's fixed value slot.
 */
const barCell = <M>(h: Html.H<M>, fraction: number | null, detail?: string) =>
	HStack(h, { className: cn("h-4", GUEST_COLS.bar) })
		.attrs({ title: detail })
		.children(
			fraction === null
				? Typography(h, {
						size: "2xs",
						tone: "faint",
						mono: true,
						className: "leading-none",
					}).children("—")
				: MeterRows(h, [{ label: "", fraction: fraction < 0.0001 ? 0 : fraction }], {
						hideLabels: true,
						className: "w-full",
					}),
		)

const guestHead = <M>(h: Html.H<M>): ReadonlyArray<View.Content<M>> => [
	ColumnHead(h, { label: "Guest", width: GUEST_COLS.name }),
	ColumnHead(h, { label: "Node", width: GUEST_COLS.node }),
	ColumnHead(h, { label: "CPU", width: GUEST_COLS.bar }),
	ColumnHead(h, { label: "Memory", width: GUEST_COLS.bar }),
	ColumnHead(h, { label: "Disk", width: GUEST_COLS.bar }),
	ColumnHead(h, { label: "Net in/out", width: GUEST_COLS.io, align: "right" }),
	ColumnHead(h, { label: "Uptime", width: GUEST_COLS.uptime, align: "right" }),
]

const STATE_TONE = { running: "ok", stopped: "neutral", unknown: "warn" } as const

const guestRow = <M>(h: Html.H<M>, guest: ProxmoxGuest, state: GuestState) => {
	const running = state === "running"
	return HStack(h, {
		gap: "4",
		className: cn("border-b border-border-subtle px-4 py-2 last:border-0", !running && CAPTION),
	})
		.attrs({ "data-proxmox-guest": guest.vmid, "data-proxmox-guest-state": state })
		.key(guest.vmid)
		.children(
			HStack(h, { gap: "2.5", className: GUEST_COLS.name }).children(
				StatusDot(h, { tone: STATE_TONE[state], size: "lg" }).attrs({
					"aria-hidden": "false",
					"aria-label":
						state === "unknown" ? "unknown: node not reporting, last values stale" : state,
					title:
						state === "unknown"
							? `Unknown: ${guest.node} is not reporting; last values are stale`
							: state,
				}),
				h.span
					.attrs({
						class: cn("w-16 shrink-0 font-mono text-2xs", CAPTION),
						title: guest.type === "qemu" ? "virtual machine" : "container",
					})
					.children(
						`${guest.vmid} `,
						h.span
							.class("text-3xs uppercase opacity-70")
							.children(guest.type === "qemu" ? "vm" : "ct"),
					),
				Typography(h, {
					size: "xs",
					tone: running ? "foreground" : "soft",
					weight: "medium",
					truncate: true,
					className: "min-w-0",
				})
					.attrs({ title: guest.name })
					.children(guest.name),
			),
			h.span.class(cn("truncate font-mono text-2xs", CAPTION, GUEST_COLS.node)).children(guest.node),
			barCell(h, running ? guest.cpu : null, `${guest.cpus} vCPU`),
			barCell(
				h,
				running ? ratio(guest.mem, guest.maxmem) : null,
				`${formatBytes(guest.mem)} / ${formatBytes(guest.maxmem)}`,
			), // PVE reports VM disk usage as 0 without the guest agent; only containers carry a real figure.
			barCell(
				h,
				running && guest.type === "lxc" ? ratio(guest.disk, guest.maxdisk) : null,
				`${formatBytes(guest.disk)} / ${formatBytes(guest.maxdisk)}`,
			),
			h.span
				.class(
					cn(
						"shrink-0 justify-end whitespace-nowrap pl-2 text-right text-2xs tabular-nums",
						CAPTION,
						GUEST_COLS.io,
					),
				)
				.children(running ? `${compactRate(guest.netIn)} / ${compactRate(guest.netOut)}` : "—"),
			h.span
				.class(cn("whitespace-nowrap text-right text-2xs tabular-nums", GUEST_COLS.uptime))
				.children(running ? formatUptime(guest.uptime) : "—"),
		)
}

const STATE_ORDER = { running: 0, unknown: 1, stopped: 2 } as const

type ShownGuest = Readonly<{ guest: ProxmoxGuest; state: GuestState }>

/** By state; the busiest first among running guests (CPU does not order the others); then by VMID. */
const shownOrder = Order.combineAll([
	Order.mapInput(Order.Number, (row: ShownGuest) => STATE_ORDER[row.state]),
	Order.mapInput(Order.flip(Order.Number), (row: ShownGuest) =>
		row.state === "running" ? row.guest.cpu : 0,
	),
	Order.mapInput(Order.Number, (row: ShownGuest) => Number(row.guest.vmid)),
])

/** The guest list as shown: node + scope + search, running first (busiest first), then stale, then stopped by VMID. */
export const shownGuests = (state: ProxmoxViewState, data: ProxmoxSnapshot): ReadonlyArray<ShownGuest> => {
	const silent = silentNodes(data)
	const q = Str.toLowerCase(Str.trim(state.query))
	const inNode = Arr.filter(
		data.guests,
		(guest) => state.nodeFilter === undefined || guest.node === state.nodeFilter,
	)
	const rows = Arr.map(inNode, (guest): ShownGuest => ({ guest, state: guestState(guest, silent) }))
	return Arr.sort(
		Arr.filter(
			rows,
			(row) =>
				(state.guestScope === undefined || row.state === state.guestScope) &&
				(q === "" ||
					Str.includes(q)(Str.toLowerCase(row.guest.name)) ||
					Str.includes(q)(row.guest.vmid)),
		),
		shownOrder,
	)
}

const guestsSection = <M>({ h, actions }: Ctx<M>, state: ProxmoxViewState, data: ProxmoxSnapshot) => {
	const silent = silentNodes(data)
	const inNode = Arr.filter(
		data.guests,
		(guest) => state.nodeFilter === undefined || guest.node === state.nodeFilter,
	)
	const shown = shownGuests(state, data)
	const count = (s: GuestState) => Arr.filter(inNode, (guest) => guestState(guest, silent) === s).length
	const running = count("running")
	const stopped = count("stopped")
	const unknown = count("unknown")
	return h.section.attrs({ class: "space-y-3", "data-proxmox-section": "guests" }).children(
		SectionHeading(h, {
			title: state.nodeFilter === undefined ? "Guests" : `Guests on ${state.nodeFilter}`,
			count: String(inNode.length),
			hint: "VMs and containers, running first and busiest first",
		}),
		FleetBand(h, {
			total: inNode.length,
			noun: "guest",
			caption: Arr.join(
				[
					`${running} running`,
					...(unknown > 0 ? [`${unknown} unknown`] : []),
					`${stopped} stopped`,
				],
				" · ",
			),
			segments: [
				{ key: "running", count: running, className: BAR_FILL.ok },
				{ key: "unknown", count: unknown, className: BAR_FILL.warn },
				{ key: "stopped", count: stopped, className: "bg-foreground-faint" },
			],
			cells: [
				{ scope: "running", label: "Running", hint: "uptime > 0", value: running, tone: "ok" },
				...(unknown > 0
					? [
							{
								scope: "unknown" as const,
								label: "Unknown",
								hint: "node not reporting",
								value: unknown,
								tone: "warn" as const,
							},
						]
					: []),
				{ scope: "stopped", label: "Stopped", hint: "powered off", value: stopped, tone: "neutral" },
			],
			activeScope: state.guestScope,
			onScopeChange: (scope) => actions.scope(scope),
		}),
		SearchToolbar(h, {
			id: "proxmox-guest-search",
			value: state.query,
			onInput: (value) => actions.query(value),
			onClear: actions.query(""),
			placeholder: "Search name or VMID…",
			trailing: `${shown.length} of ${inNode.length} guests`,
		}),
		DataTable(
			h,
			{ ariaLabel: "Guests" },
			guestHead(h),
			shown.length === 0
				? [DataTableEmpty(h, ["No guests match"])]
				: Arr.map(shown, ({ guest, state: s }) => guestRow(h, guest, s)),
		),
	)
}

// ── Storage ───────────────────────────────────────────────────────────────────

/** PATCHES #14: a node-local store reads `node · name`; shared ones by name. */
const storageLabel = (store: ProxmoxStorage): string =>
	store.shared || store.nodes.length !== 1 ? store.name : `${store.nodes[0]} · ${store.name}`

const storageRow = <M>(
	h: Html.H<M>,
	store: ProxmoxStorage,
	silent: ReadonlySet<string>,
	compact: boolean,
	inHostGroup = false,
) => {
	const isStale = isStaleStore(store, silent)
	const stale = isStale && "opacity-50 grayscale"
	const staleTitle = isStale ? "Last values before the node stopped reporting" : undefined
	const key = storageKey(store)
	const fraction = ratio(store.used, store.total)
	const level = severityLevel(fraction)
	const pct = h.span
		.class(
			cn(
				"w-11 shrink-0 text-right text-xs tabular-nums",
				level === "ok" ? CAPTION : TONE_TEXT[level],
			),
		)
		.children(formatPercent(fraction))
	const bar = Meter(h, {
		value: Number.isFinite(fraction) ? fraction : 0,
		className: "h-1.5 min-w-0 flex-1",
		fillClassName: BAR_FILL[level],
		label: `${storageLabel(store)} used`,
	})
	const freeBytes = Num.ReducerMax.combine(Num.subtract(store.total, store.used), 0)
	const free = `${formatBytes(freeBytes)} free of ${formatBytes(store.total)}`
	const title = HStack(h, { gap: "2", shrink: true }).children(
		Icon(h, "DatabaseIcon", { size: 14, className: "shrink-0 text-muted-foreground" }),
		Typography(h, {
			size: "xs",
			tone: "foreground",
			weight: "medium",
			mono: true,
			truncate: true,
		}).children(compact ? storageLabel(store) : store.name),
	)
	// Narrow side panel: two lines per store (name + % / bar + free), so nothing runs to the edge.
	if (compact)
		return VStack(h, { gap: "1.5", className: cn(DATA_TABLE_ROW, stale) })
			.attrs({ "data-proxmox-storage": key, title: staleTitle })
			.key(key)
			.children(
				HStack(h, { gap: "3", justify: "between" }).children(title, pct),
				HStack(h, { gap: "3" }).children(
					bar,
					Typography(h, {
						size: "3xs",
						tone: "soft",
						numeric: true,
						className: "shrink-0 whitespace-nowrap",
					}).children(free),
				),
			)
	return HStack(h, { gap: "4", className: cn(DATA_TABLE_ROW, "py-3", inHostGroup && "pl-8", stale) })
		.attrs({ "data-proxmox-storage": key, title: staleTitle })
		.key(key)
		.children(
			h.div
				.class("w-0 min-w-48 flex-1")
				.children(
					title,
					MetaLine(h, [
						store.type === "" ? "storage" : store.type,
						store.shared ? `shared · ${store.nodes.length} nodes` : Arr.join(store.nodes, ", "),
					]),
				),
			HStack(h, { gap: "3", className: "w-80" }).children(bar, pct),
			h.span
				.class(cn("w-56 whitespace-nowrap pr-1 text-right text-2xs tabular-nums", CAPTION))
				.children(free),
		)
}

const COMPACT_STORAGE = 4

/** PATCHES #14: a group header inside the storage table ("Cluster storage", then one per host). */
const storageGroupHeader = <M>(h: Html.H<M>, id: string, label: string, hint: string) =>
	HStack(h, { gap: "2", className: "border-b border-border-subtle bg-surface-sunken px-4 py-1.5" })
		.attrs({ "data-proxmox-storage-group": id })
		.key(`group-${id}`)
		.children(
			Icon(h, id === "cluster" ? "DatabaseIcon" : "ServerIcon", {
				size: 12,
				className: "shrink-0 text-muted-foreground",
			}),
			Typography(h, { size: "2xs", tone: "foreground", weight: "medium", mono: true }).children(label),
			Typography(h, { size: "2xs", tone: "soft" }).children(hint),
		)

/** Shared stores once under "Cluster storage"; node-local ones under their host (hosts by name). */
const groupedStorageRows = <M>(
	h: Html.H<M>,
	storage: ReadonlyArray<ProxmoxStorage>,
	silent: ReadonlySet<string>,
): ReadonlyArray<View.Content<M>> => {
	const shared = Arr.filter(storage, (store) => store.shared || store.nodes.length !== 1)
	const local = Arr.filter(storage, (store) => !(store.shared || store.nodes.length !== 1))
	const hosts = [...new Set(Arr.map(local, (store) => store.nodes[0] ?? ""))].sort()
	return [
		...(shared.length === 0
			? []
			: [
					storageGroupHeader(
						h,
						"cluster",
						"Cluster storage",
						`${shared.length} shared · counted once`,
					),
					...Arr.map(shared, (store) => storageRow(h, store, silent, false)),
				]),
		...Arr.flatMap(hosts, (host) => {
			const rows = Arr.filter(local, (store) => store.nodes[0] === host)
			return [
				storageGroupHeader(
					h,
					host,
					host,
					`${rows.length} local${silent.has(host) ? " · node not reporting, last values" : ""}`,
				),
				...Arr.map(rows, (store) => storageRow(h, store, silent, false, true)),
			]
		}),
	]
}

const storageSection = <M>({ h, actions }: Ctx<M>, data: ProxmoxSnapshot, compact: boolean) => {
	const shown = compact ? data.storage.slice(0, COMPACT_STORAGE) : data.storage
	const hidden = Num.subtract(data.storage.length, shown.length)
	const silent = silentNodes(data)
	return h.section.attrs({ class: "space-y-3", "data-proxmox-section": "storage" }).children(
		SectionHeading(h, {
			title: "Storage",
			count:
				compact && hidden > 0
					? `${shown.length} of ${data.storage.length}`
					: String(data.storage.length),
			hint: compact
				? "fullest first"
				: "shared stores once, local stores under their host; fullest first",
		}),
		DataTable(
			h,
			{ ariaLabel: "Storage" },
			compact
				? [ColumnHead(h, { label: "Storage · used · free", width: "w-full" })]
				: [
						ColumnHead(h, { label: "Storage", width: "w-0 flex-1 min-w-48" }),
						ColumnHead(h, { label: "Used", width: "w-80" }),
						ColumnHead(h, { label: "Free / capacity", width: "w-56", align: "right" }),
					],
			[
				...(shown.length === 0
					? [DataTableEmpty(h, ["No storage reported"])]
					: compact
						? Arr.map(shown, (store) => storageRow(h, store, silent, true))
						: groupedStorageRows(h, shown, silent)),
				...(hidden > 0
					? [
							// The table clips at its edge, so the focus ring draws inside the row.
							Pressable(h, {
								className:
									"flex w-full items-center justify-between px-4 py-2 text-2xs font-medium text-primary hover:bg-surface-sunken active:bg-surface-sunken focus-visible:ring-inset",
							})
								.attrs({ "data-proxmox-storage-more": String(hidden) })
								.on("click", actions.tab("storage"))
								.children(
									`+${hidden} more storage`,
									Typography(h, { mono: true }).children("Storage tab →"),
								),
						]
					: []),
			],
		),
	)
}

// ── Backups ───────────────────────────────────────────────────────────────────

/** 36 hours: a guest whose last archive is this old counts as stale. */
const STALE_BACKUP_MS = 129_600_000

const BACKUP_TEXT = {
	ok: CAPTION,
	warn: TONE_TEXT.warn,
	crit: TONE_TEXT.crit,
} satisfies Record<"ok" | "warn" | "crit", string>

const isSized = (backup: ProxmoxBackup) => backup.sizeKnown !== false

/** A byte sum over archives; `≥` when any of them has an unknown size (the sum is then a floor). */
const sumLabel = (bytes: number, hasUnknown: boolean): string =>
	hasUnknown && bytes === 0 ? "—" : `${hasUnknown ? "≥ " : ""}${formatBytes(bytes)}`

type BackupRow = Readonly<{ guest: ProxmoxGuest; last: ProxmoxBackup | undefined }>

/** Oldest last backup first, a guest without one before them all; then by VMID. */
const oldestBackupFirst = Order.combine(
	Order.mapInput(Order.Number, (row: BackupRow) => row.last?.ctime ?? 0),
	Order.mapInput(Order.Number, (row: BackupRow) => Number(row.guest.vmid)),
)

const backupsSection = <M>(h: Html.H<M>, data: ProxmoxSnapshot) => {
	const now = nowOf(data)
	const guestIds = new Set(Arr.map(data.guests, (guest) => guest.vmid))
	const latest = new Map<string, ProxmoxBackup>()
	const kept = new Map<string, { count: number; bytes: number; unknown: boolean }>()
	for (const backup of data.backups) {
		const k = kept.get(backup.vmid) ?? { count: 0, bytes: 0, unknown: false }
		kept.set(backup.vmid, {
			count: Num.increment(k.count),
			bytes: Num.sum(k.bytes, backup.size),
			unknown: k.unknown || !isSized(backup),
		})
		const seen = latest.get(backup.vmid)
		if (seen === undefined || backup.ctime > seen.ctime) latest.set(backup.vmid, backup)
	}
	const rows = Arr.sort(
		Arr.map(data.guests, (guest) => ({
			guest,
			last: latest.get(guest.vmid),
			kept: kept.get(guest.vmid) ?? { count: 0, bytes: 0, unknown: false },
		})),
		oldestBackupFirst,
	)
	// Archives of guests that no longer exist: listed as one row so the column totals add up to the header.
	const orphans = Arr.filter(data.backups, (backup) => !guestIds.has(backup.vmid))
	const orphanIds = [...new Set(Arr.map(orphans, (backup) => backup.vmid))].sort((a, b) =>
		Num.subtract(Number(a), Number(b)),
	)
	const orphanBytes = Arr.reduce(orphans, 0, (sum, backup) => Num.sum(sum, backup.size))
	const orphanUnknown = Arr.some(orphans, (backup) => !isSized(backup))
	const fresh = Arr.filter(
		rows,
		(row) => row.last !== undefined && Num.subtract(now, row.last.ctime) < STALE_BACKUP_MS,
	).length
	const stale = Arr.filter(
		rows,
		(row) => row.last !== undefined && Num.subtract(now, row.last.ctime) >= STALE_BACKUP_MS,
	).length
	const none = Arr.filter(rows, (row) => row.last === undefined).length
	const totalBytes = Arr.reduce(data.backups, 0, (sum, backup) => Num.sum(sum, backup.size))
	const unsized = Arr.filter(data.backups, (backup) => !isSized(backup)).length
	const storages = [...new Set(Arr.map(data.backups, (backup) => backup.storage))].sort()
	const enabledJobs = Arr.filter(data.backupJobs, (job) => job.enabled).length
	const cell = (className: string, text: string) =>
		h.span.class(cn("text-right text-2xs tabular-nums", className)).children(text)
	const asOf =
		data.backupsAsOfMs === null
			? "backup collector has not reported yet"
			: `backup data as of ${formatAge(Num.ReducerMax.combine(Num.subtract(now, data.backupsAsOfMs), 0))} ago`
	return h.section.attrs({ class: "space-y-3", "data-proxmox-section": "backups" }).children(
		SectionHeading(h, {
			title: "Backups",
			count: `${data.backups.length} archives · ${sumLabel(totalBytes, unsized > 0)}`,
			hint: `vzdump archives on ${storages.length === 0 ? "backup storage" : Arr.join(storages, ", ")}, oldest last-backup first · ${asOf}`,
		}),
		StatRail(h, { columns: 4 }).children(
			StatRailItem(h, {
				eyebrow: "Backed up < 36h",
				value: String(fresh),
				tone: "ok",
				valueClassName: "text-success-foreground",
				subline: `of ${data.guests.length} guests`,
			}),
			StatRailItem(h, {
				eyebrow: "Stale",
				value: String(stale),
				tone: stale > 0 ? "warn" : "ok",
				subline: "last archive older than 36h",
			}),
			StatRailItem(h, {
				eyebrow: "Never",
				value: String(none),
				tone: none > 0 ? "crit" : "ok",
				subline: "no archive on any backup storage",
			}),
			StatRailItem(h, {
				eyebrow: "Jobs enabled",
				value: `${enabledJobs}/${data.backupJobs.length}`,
				subline: `${Num.subtract(data.backupJobs.length, enabledJobs)} disabled in jobs.cfg`,
			}),
		),
		DataTable(
			h,
			{ ariaLabel: "Backups by guest" },
			[
				ColumnHead(h, { label: "Guest", width: "w-0 flex-1 min-w-56" }),
				ColumnHead(h, { label: "Last backup", width: "w-28" }),
				ColumnHead(h, { label: "Latest size", width: "w-24", align: "right" }),
				ColumnHead(h, { label: "Archives kept", width: "w-28", align: "right" }),
				ColumnHead(h, { label: "Total size", width: "w-24", align: "right" }),
			],
			[
				...Arr.map(rows, ({ guest, last, kept: k }) => {
					const age = last === undefined ? Number.POSITIVE_INFINITY : Num.subtract(now, last.ctime)
					const tone = last === undefined ? "crit" : age >= STALE_BACKUP_MS ? "warn" : "ok"
					return HStack(h, {
						gap: "4",
						className: "border-b border-border-subtle px-4 py-2 last:border-0",
					})
						.attrs({ "data-proxmox-backup": guest.vmid, "data-proxmox-backup-tone": tone })
						.key(guest.vmid)
						.children(
							HStack(h, { gap: "2.5", className: "w-0 min-w-56 flex-1" }).children(
								StatusDot(h, { tone, size: "lg" }).attrs({
									"aria-hidden": "false",
									"aria-label": tone,
								}),
								h.span
									.class(cn("w-12 shrink-0 font-mono text-2xs", CAPTION))
									.children(guest.vmid),
								Typography(h, {
									size: "xs",
									tone: "foreground",
									weight: "medium",
									truncate: true,
								}).children(guest.name),
							),
							h.span
								.attrs({
									class: cn("w-28 font-mono text-2xs", BACKUP_TEXT[tone]),
									title: Option.getOrUndefined(
										Option.map(Option.fromUndefinedOr(last), (backup) =>
											DateTime.formatIso(DateTime.makeUnsafe(backup.ctime)),
										),
									),
								})
								.children(last === undefined ? "never" : `${formatAge(age)} ago`),
							cell(
								cn("w-24", CAPTION),
								last === undefined || !isSized(last) ? "—" : formatBytes(last.size),
							),
							cell(cn("w-28", CAPTION), String(k.count)),
							cell(cn("w-24", CAPTION), k.count === 0 ? "—" : sumLabel(k.bytes, k.unknown)),
						)
				}),
				...(orphans.length > 0
					? [
							HStack(h, {
								gap: "4",
								className:
									"border-b border-border-subtle bg-surface-sunken/50 px-4 py-2 last:border-0",
							})
								.attrs({ "data-proxmox-backup": "orphans" })
								.key("orphans")
								.children(
									HStack(h, {
										gap: "2.5",
										className: cn("w-0 min-w-56 flex-1 text-xs", CAPTION),
									}).children(
										StatusDot(h, { tone: "neutral", size: "lg" }),
										`Deleted guests (${Arr.join(orphanIds, ", ")})`,
									),
									cell(cn("w-28", CAPTION), ""),
									cell(cn("w-24", CAPTION), "—"),
									cell(cn("w-28", CAPTION), String(orphans.length)),
									cell(cn("w-24", CAPTION), sumLabel(orphanBytes, orphanUnknown)),
								),
						]
					: []),
				// Totals: equal the header by construction.
				HStack(h, { gap: "4", className: "border-t px-4 py-2 font-medium" })
					.attrs({ "data-proxmox-backup-totals": `${data.backups.length}|${totalBytes}` })
					.key("totals")
					.children(
						h.span.class("w-0 min-w-56 flex-1 text-2xs text-foreground").children("Total"),
						cell("w-28", ""),
						cell("w-24", ""),
						cell("w-28 text-foreground", String(data.backups.length)),
						cell("w-24 text-foreground", sumLabel(totalBytes, unsized > 0)),
					),
				// The caveat on its own line under the totals, so it never reads as part of a figure.
				...(unsized > 0
					? [
							h.p
								.attrs({
									"data-proxmox-backup-unsized": String(unsized),
									class: cn("px-4 pb-2.5 text-2xs", CAPTION),
								})
								.key("unsized")
								.children(
									`≥ marks a sum that leaves out unknown sizes (${EMPTY_VALUE}): ${unsized} ${unsized === 1 ? "archive is" : "archives are"} older than PVE's task history.`,
								),
						]
					: []),
			],
		),
	)
}

// ── States ────────────────────────────────────────────────────────────────────

export const proxmoxLoadingBody = <M>(h: Html.H<M>): ReadonlyArray<View.Content<M>> => [
	StatRailLoading(h, 4, 4),
	h.div
		.class("grid gap-3 md:grid-cols-3")
		.children(...Arr.map([0, 1, 2], (key) => nodeCardSkeleton(h, key))),
	FleetBandLoading(h, 2),
	DataTable(
		h,
		{ ariaLabel: "Guests", isWaiting: true },
		guestHead(h),
		SkeletonRows(h, 8, () => [
			Skeleton(h, { className: "h-4 w-0 min-w-48 flex-1" }),
			Skeleton(h, { className: "h-3 w-28" }),
			Skeleton(h, { className: "h-2 w-20" }),
			Skeleton(h, { className: "h-2 w-20" }),
			Skeleton(h, { className: "h-2 w-20" }),
			Skeleton(h, { className: "hidden h-3 w-36 xl:block" }),
			Skeleton(h, { className: "h-3 w-20" }),
		]),
	),
]

export const proxmoxEmptyBody = <M>(h: Html.H<M>): ReadonlyArray<View.Content<M>> => [
	Empty(h).children(
		EmptyHeader(h).children(
			EmptyMedia(h, { variant: "icon" }).children(Icon(h, "StackPerspectiveIcon")),
			EmptyTitle(h).children("No Proxmox metrics in the last 24 hours"),
			EmptyDescription(h).children(
				"Add an OpenTelemetry metric server in Proxmox (Datacenter → Metric Server) pointing at this Maple's ingest with an ingest key. Nodes appear within a minute.",
			),
		),
		h.pre
			.class(
				"mx-auto max-w-xl overflow-x-auto rounded-md border bg-surface-sunken p-3 text-left font-mono text-2xs",
			)
			.children(
				'pvesh create /cluster/metrics/server/maple --type opentelemetry \\\n  --server <maple ingest host> --port 3474 --otel-protocol http \\\n  --otel-path /v1/metrics --otel-headers <base64 {"Authorization":"Bearer …"}>',
			),
	),
]

// ── Page ──────────────────────────────────────────────────────────────────────

export const proxmoxTabs = <M>(h: Html.H<M>, tab: Tab, actions: ProxmoxActions<M>) =>
	SegmentedSelect(h, {
		size: "sm",
		ariaLabel: "Proxmox section",
		options: Arr.map(TABS, (value) => ({ value, label: TAB_LABEL[value] })),
		value: tab,
		onChange: (next) => actions.tab(next),
	})

export const proxmoxBody = <M>(
	h: Html.H<M>,
	state: ProxmoxViewState,
	data: ProxmoxSnapshot,
	actions: ProxmoxActions<M>,
): ReadonlyArray<View.Content<M>> => {
	const ctx: Ctx<M> = { h, actions }
	switch (state.tab) {
		case "storage":
			return [clusterRail(h, data), storageSection(ctx, data, false)]
		case "backups":
			return [backupsSection(h, data)]
		default:
			return [
				clusterRail(h, data),
				h.section
					.attrs({ class: "space-y-3", "data-proxmox-section": "nodes" })
					.children(
						SectionHeading(h, {
							title: "Nodes",
							count: String(data.nodes.length),
							hint: "press a node to scope the guests below",
						}),
						h.div
							.class("grid gap-3 md:grid-cols-3")
							.children(...Arr.map(data.nodes, (node) => nodeCard(ctx, node, state, data))),
					),
				h.div
					.class("grid gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem]")
					.children(
						guestsSection(ctx, state, data),
						h.div.class("min-w-0").children(storageSection(ctx, data, true)),
					),
			]
	}
}

export const proxmoxDescription = (data: ProxmoxSnapshot): string =>
	`${data.cluster} · PVE ${data.pveVersion} · ${data.nodes.length} nodes, ${data.guests.length} guests`

// ── Page ──────────────────────────────────────────────────────────────────────

export const ProxmoxProps = nativePageProps({ search: InfraProxmoxSearch })
type Search = (typeof ProxmoxProps.Type)["search"]

export const ProxmoxMessage = UiSchema.TaggedEnum({
	TickedRefresh: {},
	ClickedRetry: {},
	ClickedTab: { tab: Tab },
	ChangedQuery: { value: Schema.String },
	ChangedGuestScope: { scope: Schema.optionalKey(GuestScope) },
	ClickedNode: { node: Schema.String },
})
type Msg = typeof ProxmoxMessage.Type

/** The URL's view state, with the defaults the lab uses. */
export const viewStateOf = (search: Search): ProxmoxViewState => ({
	tab: search.tab ?? "overview",
	query: search.q ?? "",
	guestScope: search.scope,
	nodeFilter: search.node,
})

const ACTIONS: ProxmoxActions<Msg> = {
	tab: (tab) => ProxmoxMessage.ClickedTab({ tab }),
	query: (value) => ProxmoxMessage.ChangedQuery({ value }),
	scope: (scope) =>
		scope === undefined
			? ProxmoxMessage.ChangedGuestScope({})
			: ProxmoxMessage.ChangedGuestScope({ scope }),
	node: (node) => ProxmoxMessage.ClickedNode({ node }),
}

const pageOf = (search: Search): PushPlatformPage<ProxmoxSnapshot, Msg> => ({
	slug: "proxmox",
	title: "Proxmox",
	description: "Proxmox VE clusters reporting through the native OpenTelemetry metric server.",
	describe: proxmoxDescription,
	isEmpty: (data) => data.nodes.length === 0,
	body: (h, data) => proxmoxBody(h, viewStateOf(search), data, ACTIONS),
	loading: (h) => proxmoxLoadingBody(h),
	empty: (h) => proxmoxEmptyBody(h),
	actions: (h) => proxmoxTabs(h, viewStateOf(search).tab, ACTIONS),
	onRetry: ProxmoxMessage.ClickedRetry(),
})

/** Tab, node and scope push a history entry; typing replaces it so Back is not one step per key. */
const navigate = (search: Search, isReplace = false) =>
	Navigate.make({ url: hrefOf(AppRoute.InfraProxmox({ search })), isReplace })

const ProxmoxDef = Html.component({
	name: "ProxmoxPage",
	props: ProxmoxProps,
	model: Schema.Struct({}),
	message: ProxmoxMessage,
	queries: {
		snapshot: { query: ReadProxmoxSnapshot, args: ({ props }) => ({ orgId: props.context.orgId }) },
	},
})

export const ProxmoxPageNoDeps = ProxmoxDef.make({
	init: ($) => $.set({}),
	update: {
		TickedRefresh: ($) => $.run(refreshSnapshot),
		ClickedRetry: ($) => $.run(refreshSnapshot),
		ClickedTab: ($, { tab }) =>
			$.run(navigate({ ...$.props.search, tab: tab === "overview" ? undefined : tab })),
		ChangedQuery: ($, { value }) =>
			$.run(navigate({ ...$.props.search, q: value === "" ? undefined : value }, true)),
		ChangedGuestScope: ($, message) => $.run(navigate({ ...$.props.search, scope: message.scope })),
		ClickedNode: ($, { node }) =>
			$.run(
				navigate({
					...$.props.search,
					node: $.props.search.node === node ? undefined : node,
					tab: undefined,
				}),
			),
	},
	subscriptions: () => [
		// A push platform has no pull source to link to.
		reportSource(null),
		pushPlatformPoll("proxmox", ProxmoxMessage.TickedRefresh()),
	],
	view: (h) => PushPlatformView(h, pageOf(h.props.search), h.queries.snapshot),
})

export const ProxmoxPage = ProxmoxPageNoDeps.pipe(
	Component.provide([ReadProxmoxSnapshot.layer, RefreshPushPlatforms.layer, ...appRequestsLayer]),
)
