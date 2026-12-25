// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/**
 * `/infra/postgres` (NevrLabs selfhost, PATCHES #26): instance health in Maple's kit, the Atlas page's
 * anatomy (stat rail, then one row per instance). Patroni columns read "—" for a standalone instance.
 */
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { formatBytes } from "@maple/ui/lib/format"
import { cn } from "@maple/ui/lib/utils"
import { Badge } from "@maple/views/kit/Display"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@maple/views/kit/Empty"
import { Icon } from "@maple/views/kit/Icon"
import { Meter } from "@maple/views/kit/Meter"
import { MiniBars } from "@maple/views/kit/MiniBars"
import { Skeleton } from "@maple/views/kit/Skeleton"
import { HStack, VStack } from "@maple/views/kit/Stack"
import { Typography } from "@maple/views/kit/Typography"
import { Array as Arr, Number as Num, Order, Result, Schema, String as Str } from "effect"
import { InfraPostgresSearch } from "../../../route/search"
import { appRequestsLayer } from "../../../app-requests"
import { reportSource } from "../../../chrome"
import { nativePageProps } from "../../../context"
import { ColumnHead, DataTable, DataTableEmpty, SkeletonRows } from "../../../kit/DataTable"
import { SectionHeading } from "../../../kit/SectionHeading"
import { StatRail, StatRailItem, StatRailLoading } from "../../../kit/StatRail"
import {
	type PgInstance,
	type PostgresSnapshot,
	SILENT_AFTER_MS,
} from "../model/postgres/model"
import { ReadPostgresSnapshot, RefreshPushPlatforms } from "../../../queries/push-platforms"
import { DATA_TABLE_ROW, Fact, sparkBars, StateDot, TwoLine } from "../push-kit/parts"
import {
	PushPlatformMessage,
	type PushPlatformPage,
	PushPlatformView,
	pushPlatformPoll,
	refreshSnapshot,
} from "../push-kit/PushPlatformPage"

type H = Html.H<PushPlatformMessage>

const lastSeen = (node: PgInstance) => Num.ReducerMax.combine(node.lastSeenMs, node.patroni?.lastSeenMs ?? 0)

export const isDown = (node: PgInstance, nowMs: number) =>
	Num.subtract(nowMs, lastSeen(node)) > SILENT_AFTER_MS ||
	(node.patroni !== null && node.patroni.running < 1)

const silentFor = (node: PgInstance, now: number) =>
	node.patroni !== null && node.patroni.running < 1 && Num.subtract(now, lastSeen(node)) <= SILENT_AFTER_MS
		? "postgres stopped"
		: `silent ${Num.ReducerMax.combine(1, Num.round(Num.divideUnsafe(Num.subtract(now, lastSeen(node)), 60_000), 0))}m`

export type Role = "leader" | "replica" | "standalone" | "unknown"
export const roleOf = (node: PgInstance): Role =>
	node.patroni === null
		? "standalone"
		: node.patroni.primary === 1
			? "leader"
			: node.patroni.replica === 1
				? "replica"
				: "unknown"
const ROLE_LABEL = {
	leader: "Leader",
	replica: "Replica",
	standalone: "Standalone",
	unknown: "No role",
} as const
/** A down member's role is its last report, so it reads as history: "was leader". */
const DOWN_LABEL = {
	leader: "Down · was leader",
	replica: "Down · was replica",
	standalone: "Down",
	unknown: "Down",
} as const

/** 170009 → 17.9, 90624 → 9.6.24. */
export const versionLabel = (v: number): string =>
	v <= 0
		? "—"
		: v >= 100_000
			? `${Math.floor(Num.divideUnsafe(v, 10000))}.${Num.remainder(v, 10000)}`
			: `${Math.floor(Num.divideUnsafe(v, 10000))}.${Num.remainder(Math.floor(Num.divideUnsafe(v, 100)), 100)}.${Num.remainder(v, 100)}`

const ratio = (used: number, total: number) => (total > 0 ? Num.divideUnsafe(used, total) : 0)
const rate = (n: number) => (n >= 100 ? n.toFixed(0) : n.toFixed(1))
const pct = (n: number) => `${Num.multiply(n, 100).toFixed(n >= 0.995 ? 2 : 1)}%`

const ROLE_RANK = { leader: 0, replica: 1, standalone: 2, unknown: 3 } as const

/** Leaders first, then replicas, then by host. */
export const orderedInstances = (data: PostgresSnapshot): ReadonlyArray<PgInstance> =>
	Arr.sort(
		data.instances,
		Order.combine(
			Order.mapInput(Order.Number, (node: PgInstance) => ROLE_RANK[roleOf(node)]),
			Order.mapInput(Order.String, (node: PgInstance) => node.host),
		),
	)

/** Live leaders per Patroni scope; a scope with anything but one has lost (or split) its leader. */
export const leadersByScope = (data: PostgresSnapshot): ReadonlyMap<string, number> => {
	const now = data.capturedAtMs
	const scopes = new Map<string, number>()
	for (const node of data.instances) {
		if (node.patroni === null) continue
		const live = !isDown(node, now) && roleOf(node) === "leader"
		scopes.set(node.patroni.scope, Num.sum(scopes.get(node.patroni.scope) ?? 0, live ? 1 : 0))
	}
	return scopes
}

const RoleBadge = (h: H, role: Role, down: boolean) =>
	Badge(h, {
		variant: down || role === "unknown" ? "crit" : role === "leader" ? "live" : "muted",
		size: "sm",
		pill: true,
	}).children(down ? DOWN_LABEL[role] : ROLE_LABEL[role])

const ConnSpark = (h: H, node: PgInstance, className: string) => {
	const values = node.connectionsSpark
	if (values.length < 2) return Typography(h, { size: "2xs", tone: "faint", mono: true }).children("—")
	const lo = Num.ReducerMin.combineAll(values)
	const hi = Num.ReducerMax.combineAll(values)
	if (Num.round(hi, 0) === Num.round(lo, 0))
		return Typography(h, { size: "2xs", tone: "soft", numeric: true }).children(
			`steady ${Num.round(lo, 0)}`,
		)
	return HStack(h, { gap: "2", className: "w-full min-w-0" }).children(
		MiniBars(h, {
			values: sparkBars(values, lo, hi),
			color: "var(--chart-2)",
			className,
			label: `${node.host} connections, last 6 hours, ${Num.round(lo, 0)} to ${Num.round(hi, 0)}`,
		}),
		Typography(h, {
			size: "2xs",
			tone: "soft",
			numeric: true,
			className: "whitespace-nowrap",
		}).children(`${Num.round(lo, 0)}–${Num.round(hi, 0)}`),
	)
}

const connectionsText = (node: PgInstance) =>
	node.maxConnections > 0 ? `${node.connections} / ${node.maxConnections}` : String(node.connections)

const ConnMeter = (h: H, node: PgInstance) => {
	const used = ratio(node.connections, node.maxConnections)
	return VStack(h, { gap: "1", className: "w-full" }).children(
		Typography(h, { size: "xs", numeric: true, className: "text-right" }).children(connectionsText(node)),
		Meter(h, {
			value: used,
			className: "h-1 w-full",
			tone: used >= 0.85 ? "crit" : used >= 0.7 ? "warn" : "ok",
			label: `${node.host} connections used`,
		}),
	)
}

/** Replication: a replica's bytes behind its leader; a leader's timeline. */
const replicationText = (node: PgInstance): string => {
	const p = node.patroni
	if (p === null) return "—"
	if (roleOf(node) === "leader") return `timeline ${p.timeline}`
	if (node.lagBytes === null) return p.streaming === 1 ? "streaming" : "not streaming"
	return `${formatBytes(node.lagBytes)} behind`
}

const replicationSub = (node: PgInstance): string => {
	const p = node.patroni
	if (p === null) return ""
	if (roleOf(node) === "leader") return p.paused === 1 ? "cluster paused" : p.scope
	return p.streaming === 1 ? "streaming" : "not streaming"
}

// ── Rail ──────────────────────────────────────────────────────────────────────

const Rail = (h: H, data: PostgresSnapshot) => {
	const now = data.capturedAtMs
	const live = Arr.filter(data.instances, (node) => !isDown(node, now))
	const down = Arr.map(
		Arr.filter(data.instances, (node) => isDown(node, now)),
		(node) => node.host,
	)
	const scopes = leadersByScope(data)
	const badScopes = Arr.filter([...scopes], ([, n]) => n !== 1)
	const lags = Arr.filterMap(live, (node) =>
		node.lagBytes === null ? Result.failVoid : Result.succeed(node.lagBytes),
	)
	const worstLag = Arr.isReadonlyArrayNonEmpty(lags) ? Arr.max(lags, Order.Number) : null
	const used = (node: PgInstance) => ratio(node.connections, node.maxConnections)
	const busiest = Arr.isReadonlyArrayNonEmpty(live)
		? Arr.max(live, Order.mapInput(Order.Number, used))
		: undefined
	const busiestRatio = busiest === undefined ? 0 : used(busiest)
	const tps = Arr.reduce(live, 0, (sum, node) => Num.sum(sum, node.tps))
	const hits = Arr.filterMap(live, (node) =>
		node.cacheHit === null ? Result.failVoid : Result.succeed(node.cacheHit),
	)
	const worstHit = Arr.isReadonlyArrayNonEmpty(hits) ? Arr.min(hits, Order.Number) : null
	return StatRail(h, { columns: 5 }).children(
		StatRailItem(h, {
			eyebrow: "Instances up",
			value: `${live.length}/${data.instances.length}`,
			tone: down.length === 0 && badScopes.length === 0 ? "ok" : "crit",
			subline:
				badScopes.length > 0
					? Arr.join(
							Arr.map(
								badScopes,
								([scope, n]) => `${scope}: ${n === 0 ? "no leader" : `${n} leaders`}`,
							),
							", ",
						)
					: down.length > 0
						? `${Arr.join(down, ", ")} down`
						: scopes.size === 0
							? "standalone"
							: scopes.size === 1
								? "1 leader"
								: `${scopes.size} clusters, 1 leader each`,
		}),
		StatRailItem(h, {
			eyebrow: "Replication lag",
			value: worstLag === null ? "—" : formatBytes(worstLag),
			tone: worstLag !== null && worstLag > 67_108_864 ? "warn" : "ok", // 64 MiB
			subline: worstLag === null ? "no streaming replicas" : "worst replica, bytes",
		}),
		StatRailItem(h, {
			eyebrow: "Connections",
			value: busiest === undefined ? "—" : pct(busiestRatio),
			tone: busiestRatio >= 0.85 ? "crit" : busiestRatio >= 0.7 ? "warn" : "ok",
			subline: busiest === undefined ? "" : `busiest: ${busiest.host}`,
		}),
		StatRailItem(h, {
			eyebrow: "Transactions",
			value: `${rate(tps)}/s`,
			subline: "live instances, 15 min",
		}),
		StatRailItem(h, {
			eyebrow: "Cache hit",
			value: worstHit === null ? "—" : pct(worstHit),
			tone: worstHit !== null && worstHit < 0.9 ? "warn" : "ok",
			subline: "worst live instance, 15 min",
		}),
	)
}

// ── Instances ─────────────────────────────────────────────────────────────────

const COLS = {
	name: "w-0 min-w-28 flex-1",
	role: "w-36 shrink-0",
	version: "w-14 shrink-0 hidden 2xl:flex",
	conns: "w-28 shrink-0",
	spark: "w-30 shrink-0 hidden xl:flex",
	tps: "w-16 shrink-0",
	cache: "w-20 shrink-0",
	repl: "w-36 shrink-0",
	size: "w-24 shrink-0",
} as const

const Head = (h: H) => [
	ColumnHead(h, { label: "Instance", width: COLS.name }),
	ColumnHead(h, { label: "Role", width: COLS.role }),
	ColumnHead(h, { label: "Version", width: COLS.version }),
	ColumnHead(h, { label: "Connections", width: COLS.conns, align: "right" }),
	ColumnHead(h, { label: "6h trend", width: COLS.spark }),
	ColumnHead(h, {
		label: "Tx/s",
		width: COLS.tps,
		align: "right",
		tooltip: "commits + rollbacks per second, last 15 min",
	}),
	ColumnHead(h, {
		label: "Hit ratio",
		width: COLS.cache,
		align: "right",
		tooltip: "Buffer cache: blks_hit / (blks_hit + blks_read), last 15 min",
	}),
	ColumnHead(h, {
		label: "Replication",
		width: COLS.repl,
		align: "right",
		tooltip: "Replica: bytes behind the leader's WAL position. Leader: timeline.",
	}),
	ColumnHead(h, { label: "Size", width: COLS.size, align: "right" }),
]

const Row = (h: H, node: PgInstance, now: number) => {
	const down = isDown(node, now)
	const role = roleOf(node)
	return HStack(h, { gap: "4", className: cn(DATA_TABLE_ROW, down && "opacity-50") })
		.key(node.host)
		.attrs({ "data-pg-node": node.host, "data-pg-node-state": down ? "down" : "up" })
		.children(
			HStack(h, { gap: "2.5", className: COLS.name }).children(
				StateDot(h, down),
				VStack(h, { gap: "0", className: "min-w-0" }).children(
					Typography(h, { size: "xs", weight: "medium", mono: true, truncate: true }).children(
						node.host,
					),
					down &&
						Typography(h, { size: "2xs", tone: "error", mono: true }).children(
							silentFor(node, now),
						),
				),
			),
			h.div.class(COLS.role).children(RoleBadge(h, role, down)),
			Typography(h, { size: "2xs", tone: "soft", mono: true, className: COLS.version }).children(
				versionLabel(node.patroni?.version ?? 0),
			),
			h.div.class(COLS.conns).children(ConnMeter(h, node)),
			h.div.class(COLS.spark).children(ConnSpark(h, node, "h-5 w-14 shrink-0")),
			Typography(h, {
				size: "xs",
				numeric: true,
				className: cn("text-right", COLS.tps),
			}).children(down ? "—" : rate(node.tps)),
			Typography(h, {
				size: "xs",
				numeric: true,
				className: cn("text-right", COLS.cache),
			}).children(down || node.cacheHit === null ? "—" : pct(node.cacheHit)),
			TwoLine(
				h,
				replicationText(node),
				replicationSub(node),
				COLS.repl,
				role === "replica" && node.patroni?.streaming !== 1 ? "error" : "soft",
			),
			TwoLine(h, formatBytes(node.sizeBytes), `${node.databases} databases`, COLS.size),
		)
}

const Card = (h: H, node: PgInstance, now: number) => {
	const down = isDown(node, now)
	return VStack(h, {
		gap: "3",
		className: cn("min-w-0 rounded-md border bg-card p-3", down && "opacity-50"),
	})
		.key(node.host)
		.attrs({ "data-pg-card": node.host })
		.children(
			HStack(h, { gap: "2", justify: "between" }).children(
				HStack(h, { gap: "2", shrink: true }).children(
					StateDot(h, down),
					Typography(h, { size: "xs", weight: "medium", mono: true, truncate: true }).children(
						node.host,
					),
					down &&
						Typography(h, {
							size: "2xs",
							tone: "error",
							mono: true,
							className: "whitespace-nowrap",
						}).children(silentFor(node, now)),
				),
				RoleBadge(h, roleOf(node), down),
			),
			h.div
				.class("grid grid-cols-2 gap-x-3 gap-y-2")
				.children(
					Fact(h, "Connections", connectionsText(node)),
					Fact(h, "Tx/s", down ? "—" : rate(node.tps)),
					Fact(h, "Hit ratio", down || node.cacheHit === null ? "—" : pct(node.cacheHit)),
					Fact(h, "Replication", replicationText(node)),
					Fact(h, "Size", `${formatBytes(node.sizeBytes)} · ${node.databases} DBs`),
					Fact(h, "Version", versionLabel(node.patroni?.version ?? 0), true),
				),
			ConnSpark(h, node, "h-6 min-w-0 flex-1"),
		)
}

const Instances = (h: H, data: PostgresSnapshot) => {
	const nodes = orderedInstances(data)
	const now = data.capturedAtMs
	return h.section.attrs({ class: "space-y-3", "data-pg-section": "instances" }).children(
		SectionHeading(h, {
			title: "Instances",
			count: String(nodes.length),
			hint: "leaders first · rates over the last 15 minutes",
		}),
		h.div
			.class("hidden md:block")
			.children(
				DataTable(
					h,
					{ ariaLabel: "PostgreSQL instances" },
					Head(h),
					nodes.length === 0
						? [DataTableEmpty(h, ["No instances reporting"])]
						: Arr.map(nodes, (node) => Row(h, node, now)),
				),
			),
		VStack(h, { gap: "3", className: "md:hidden" }).children(
			...Arr.map(nodes, (node) => Card(h, node, now)),
		),
	)
}

export const postgresDescription = (data: PostgresSnapshot): string => {
	const scopes = [...leadersByScope(data).keys()]
	const standalone = Arr.filter(data.instances, (node) => node.patroni === null).length
	return Arr.join(
		Arr.filter(
			[
				...Arr.map(scopes, (scope) => `Patroni ${scope}`),
				standalone > 0 ? `${standalone} standalone` : "",
				`${data.instances.length} instances`,
				"postgresql receiver, every 60 s",
			],
			Str.isNonEmpty,
		),
		" · ",
	)
}

const PAGE: PushPlatformPage<PostgresSnapshot, PushPlatformMessage> = {
	slug: "postgres",
	title: "PostgreSQL",
	description: "PostgreSQL instances reporting through the OpenTelemetry postgresql receiver.",
	describe: postgresDescription,
	isEmpty: (data) => data.instances.length === 0,
	body: (h, data) => [Rail(h, data), Instances(h, data)],
	loading: (h) => [
		StatRailLoading(h, 5, 5),
		DataTable(
			h,
			{ ariaLabel: "PostgreSQL instances", isWaiting: true },
			Head(h),
			SkeletonRows(h, 3, () => [
				Skeleton(h, { className: "h-4 w-0 min-w-36 flex-1" }),
				Skeleton(h, { className: "h-3 w-24" }),
				Skeleton(h, { className: "h-3 w-24" }),
				Skeleton(h, { className: "h-2 w-40" }),
				Skeleton(h, { className: "h-3 w-28" }),
			]),
		),
	],
	empty: (h) => [
		Empty(h).children(
			EmptyHeader(h).children(
				EmptyMedia(h, { variant: "icon" }).children(Icon(h, "PostgresIcon")),
				EmptyTitle(h).children("No PostgreSQL metrics in the last hour"),
				EmptyDescription(h).children(
					"Connect a PostgreSQL source (Sources → Connect a source → PostgreSQL): a collector beside each instance runs the postgresql receiver, plus Patroni's /metrics for a cluster. Instances appear within a minute.",
				),
			),
		),
	],
	onRetry: PushPlatformMessage.ClickedRetry(),
}

export const PostgresProps = nativePageProps({ search: InfraPostgresSearch })

const PostgresDef = Html.component({
	name: "PostgresPage",
	props: PostgresProps,
	model: Schema.Struct({}),
	message: PushPlatformMessage,
	queries: {
		snapshot: { query: ReadPostgresSnapshot, args: ({ props }) => ({ orgId: props.context.orgId }) },
	},
})

export const PostgresPageNoDeps = PostgresDef.make({
	init: ($) => $.set({}),
	update: {
		TickedRefresh: ($) => $.run(refreshSnapshot),
		ClickedRetry: ($) => $.run(refreshSnapshot),
	},
	subscriptions: () => [
		// A push platform has no pull source to link to.
		reportSource(null),
		pushPlatformPoll("postgres", PushPlatformMessage.TickedRefresh()),
	],
	view: (h) => PushPlatformView(h, PAGE, h.queries.snapshot),
})

export const PostgresPage = PostgresPageNoDeps.pipe(
	Component.provide([ReadPostgresSnapshot.layer, RefreshPushPlatforms.layer, ...appRequestsLayer]),
)
