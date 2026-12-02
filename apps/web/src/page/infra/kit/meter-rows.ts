import { severityLevel } from "./format"
import { BAR_FILL, BAR_VALUE_TONE } from "../../kit/severity-tokens"
import { EMPTY_VALUE, formatPercent } from "@maple/ui/lib/format"
import { cn } from "@maple/ui/lib/utils"
import type { Html, HtmlBuilder } from "foldkit/html"
import { meter } from "@maple/views/ui/meter"
import { hstack, vstackClass } from "@maple/views/ui/stack"
import { Array as Arr } from "effect"

export type MeterRow = Readonly<{
	label: string
	fraction: number
	/**
	 * The absolute figure beside the percent ("12.9 GB / 35.4 GB"), for a reader who should not have to
	 * multiply; left out where none was collected.
	 */
	detail?: string | undefined
}>

const hasDetail = (row: MeterRow) => row.detail !== undefined && row.detail !== ""

/**
 * `hideBarBelowMd`: a group with figures drops every bar below `md`, so its rows stay alike; the percent
 * and the figure are what the reader needs there, and the bar's room is what they lack.
 */
const meterRow = <M>(h: HtmlBuilder<M>, row: MeterRow, hideLabel: boolean, hideBarBelowMd: boolean): Html => {
	const finite = Number.isFinite(row.fraction)
	const clamped = finite ? Math.max(0, Math.min(1, row.fraction)) : 0
	const level = severityLevel(clamped)
	const detail = hasDetail(row) ? row.detail : undefined
	return hstack(
		h,
		{ gap: "2", align: "center", className: "leading-none", attributes: [h.Key(row.label)] },
		[
			...(hideLabel
				? []
				: [
						h.span(
							[
								h.Class(
									cn(
										"w-8",
										"shrink-0 font-mono text-3xs tracking-caption text-foreground-subtle",
									),
								),
							],
							[row.label],
						),
					]),
			meter(h, {
				value: clamped,
				corners: "hairline",
				className: cn("h-[3px] flex-1", hideBarBelowMd && "hidden md:block"),
				fillClassName: BAR_FILL[level],
			}),
			h.span(
				[h.Class(cn("w-9", "shrink-0 text-right text-2xs tabular-nums", BAR_VALUE_TONE[level]))],
				[finite ? formatPercent(row.fraction) : EMPTY_VALUE],
			),
			...(detail === undefined
				? []
				: [
						h.span(
							[
								// Fixed from `md` up; below it the bar is gone and the figure takes its room.
								h.Class(
									"min-w-0 flex-1 truncate text-right text-2xs tabular-nums text-muted-foreground md:w-28 md:flex-none",
								),
								h.Title(detail),
							],
							[detail],
						),
					]),
		],
	)
}

export const meterRows = <M>(
	h: HtmlBuilder<M>,
	meters: ReadonlyArray<MeterRow>,
	options: Readonly<{ hideLabels?: boolean; className?: string }> = {},
): Html => {
	const hideBarBelowMd = Arr.some(meters, hasDetail)
	return h.div(
		[h.Class(cn(vstackClass({ gap: "1" }), options.className))],
		Arr.map(meters, (row) => meterRow(h, row, options.hideLabels === true, hideBarBelowMd)),
	)
}
