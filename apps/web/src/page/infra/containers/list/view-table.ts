import { formatBytesUsedOfTotal, formatWholePercent } from "../../kit/format"
import type { Html, HtmlBuilder } from "foldkit/html"
import { AppRoute, hrefOf } from "../../../../route"
import { middleTruncate } from "@maple/views/ui/middle-truncate"
import { skeleton } from "@maple/views/ui/skeleton"
import { avgPeak } from "../../kit/avg-peak"
import {
	columnHead,
	dataTable,
	dataTableEmpty,
	headSort,
	ROW_LINK_CLASS,
	skeletonRows,
} from "../../../kit/data-table"
import type { SortDir } from "../../../kit/table-sort"
import { meterRows } from "../../kit/meter-rows"
import { metaLine } from "../../kit/meta-line"
import { listRelativeTime } from "../../../kit/relative-time"
import { hostStatusBadge } from "../../kit/status"
import { type ContainerSortKey, Message } from "./message"
import type { ContainerRow } from "./model"
import { typographyClass } from "@maple/views/ui/typography"
import { hstack } from "@maple/views/ui/stack"
import { column, columnClass } from "@maple/views/ui/column"
import { Array as Arr } from "effect"

type H = HtmlBuilder<Message>
type Sort = Readonly<{ key: string | null; dir: SortDir }> | null

const head = (sort: Sort, key: ContainerSortKey) =>
	headSort(sort, key, (k) => Message.ClickedSort({ key: k }))

const columns = (h: H, sort: Sort): ReadonlyArray<Html> => [
	columnHead(h, {
		label: "Container",
		sort: head(sort, "containerName"),
		width: columnClass({ min: "64" }),
	}),
	// Lanes key on the page column (see the pod table for the arithmetic).
	columnHead(h, {
		label: "Peak saturation",
		sort: head(sort, "saturation"),
		width: "w-82",
		hidden: "hidden @min-[800px]/page:flex",
	}),
	columnHead(h, {
		label: "CPU",
		sort: head(sort, "cpuPct"),
		align: "right",
		width: "w-32",
		hidden: "hidden @min-[944px]/page:flex",
	}),
	columnHead(h, {
		label: "Mem of limit",
		sort: head(sort, "memoryPct"),
		align: "right",
		width: "w-32",
		hidden: "hidden @min-[1088px]/page:flex",
	}),
	columnHead(h, {
		label: "Last seen",
		sort: head(sort, "lastSeen"),
		align: "right",
		width: "w-24",
		// A phone shows the status badge, not the age (needs 400).
		hidden: "hidden @min-[456px]/page:flex",
	}),
]

export const containerTableLoading = (h: H): Html =>
	dataTable(
		h,
		{ ariaLabel: "Containers" },
		columns(h, null),
		skeletonRows(h, 6, () => [
			column(h, { min: "64" }, [
				skeleton(h, "h-4 w-48"),
				skeleton(h, "mt-1.5 h-3 w-40"),
				skeleton(h, "mt-2 h-6 w-48 @min-[800px]/page:hidden"),
			]),
			skeleton(h, "hidden h-6 w-82 @min-[800px]/page:block"),
			skeleton(h, "hidden h-3 w-32 @min-[944px]/page:block"),
			skeleton(h, "hidden h-3 w-32 @min-[1088px]/page:block"),
			skeleton(h, "hidden h-3 w-24 @min-[456px]/page:block"),
		]),
	)

export type ContainerTableInputs = Readonly<{
	sortBy: ContainerSortKey
	sortDir: SortDir
	isWaiting: boolean
	referenceTime: string
	nowMs: number
	timeZone: string
}>

/**
 * The peak meters; memory carries the bytes its percent divides (usage of the limit, or of the host's
 * memory when none is set). CPU has no figure: docker's CPU percent is not a share of a core count.
 */
const saturationMeters = (h: H, container: ContainerRow): Html =>
	meterRows(
		h,
		[
			{ label: "CPU", fraction: container.cpuPctPeak },
			{
				label: "MEM",
				fraction: container.memoryPctPeak,
				detail: formatBytesUsedOfTotal(container.memoryBytesPeak, container.memoryLimitBytes),
			},
		],
		{ figureLane: true },
	)

const containerRow = (h: H, container: ContainerRow, inputs: ContainerTableInputs): Html =>
	h.a(
		[
			h.Key(`${container.hostName}/${container.containerName}`),
			h.Href(
				hrefOf(
					AppRoute.InfraContainer({
						containerName: container.containerName,
						search: container.hostName ? { host: container.hostName } : {},
					}),
				),
			),
			h.Class(ROW_LINK_CLASS),
		],
		[
			column(h, { min: "64" }, [
				hstack(h, { gap: "2" }, [
					middleTruncate(h, {
						text: container.containerName,
						tail: 12,
						mono: true,
						className: typographyClass({
							size: "xs",
							tone: "foreground",
							weight: "medium",
							className: "group-hover:text-primary",
						}),
					}),
					hostStatusBadge(h, {
						quiet: true,
						lastSeen: container.lastSeen,
						referenceMs: inputs.referenceTime,
					}),
				]),
				metaLine(h, [
					container.hostName && `host ${container.hostName}`,
					container.composeProject && `compose ${container.composeProject}`,
					container.imageName && `image ${container.imageName}`,
				]),
				h.div([h.Class("mt-2 @min-[800px]/page:hidden")], [saturationMeters(h, container)]),
			]),
			h.div([h.Class("hidden w-82 @min-[800px]/page:block")], [saturationMeters(h, container)]),
			h.div(
				[h.Class("hidden w-32 text-right @min-[944px]/page:block")],
				[
					avgPeak(h, {
						avg: container.cpuPct,
						peak: container.cpuPctPeak,
						format: formatWholePercent,
					}),
				],
			),
			h.div(
				[h.Class("hidden w-32 text-right @min-[1088px]/page:block")],
				[
					avgPeak(h, {
						avg: container.memoryPct,
						peak: container.memoryPctPeak,
						format: formatWholePercent,
					}),
				],
			),
			h.div(
				[h.Class("hidden w-24 text-right @min-[456px]/page:block")],
				[
					listRelativeTime(h, {
						value: container.lastSeen,
						nowMs: inputs.nowMs,
						timeZone: inputs.timeZone,
						mono: true,
						className: typographyClass({
							size: "2xs",
							tone: "muted",
							className: "cursor-default",
						}),
					}),
				],
			),
		],
	)

export const containerTable = (
	h: H,
	containers: ReadonlyArray<ContainerRow>,
	inputs: ContainerTableInputs,
): Html =>
	dataTable(
		h,
		{ ariaLabel: "Containers", isWaiting: inputs.isWaiting },
		columns(h, { key: inputs.sortBy, dir: inputs.sortDir }),
		containers.length === 0
			? [
					dataTableEmpty(h, ["No containers match these filters"], {
						onClear: Message.ClickedClearFilters(),
					}),
				]
			: Arr.map(containers, (container) => containerRow(h, container, inputs)),
	)
