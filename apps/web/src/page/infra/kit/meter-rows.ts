import { severityLevel } from "./format"
import { BAR_FILL, BAR_VALUE_TONE } from "../../kit/severity-tokens"
import { EMPTY_VALUE, formatPercent } from "@maple/ui/lib/format"
import { cn } from "@maple/ui/lib/utils"
import type { Html, HtmlBuilder } from "foldkit/html"
import { meter } from "@maple/views/ui/meter"
import { hstack, vstackClass } from "@maple/views/ui/stack"
import { typography } from "@maple/views/ui/typography"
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
 * `figureSlot`: every row gets the same figure lane, empty where a row has none, so the bars keep one
 * length and the percents one column.
 */
const meterRow = <M>(h: HtmlBuilder<M>, row: MeterRow, hideLabel: boolean, figureSlot: boolean): Html => {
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
				className: "h-[3px] flex-1",
				fillClassName: BAR_FILL[level],
			}),
			h.span(
				[h.Class(cn("w-9", "shrink-0 text-right text-2xs tabular-nums", BAR_VALUE_TONE[level]))],
				[finite ? formatPercent(row.fraction) : EMPTY_VALUE],
			),
			...(figureSlot
				? [
						typography(
							h,
							{
								size: "2xs",
								tone: "muted",
								numeric: true,
								truncate: true,
								align: "right",
								className: "w-28 shrink-0",
								attributes: [
									h.DataAttribute("slot", "meter-figure"),
									...(detail === undefined ? [] : [h.Title(detail)]),
								],
							},
							detail === undefined ? [] : [detail],
						),
					]
				: []),
		],
	)
}

export const meterRows = <M>(
	h: HtmlBuilder<M>,
	meters: ReadonlyArray<MeterRow>,
	options: Readonly<{
		hideLabels?: boolean
		className?: string
		/**
		 * Keep the figure lane even when no row has a figure: a list whose other entries carry figures (a
		 * host table, a node grid) then draws every entry's bars on one length.
		 */
		figureLane?: boolean
	}> = {},
): Html => {
	const figureSlot = options.figureLane === true || Arr.some(meters, hasDetail)
	return h.div(
		[h.Class(cn(vstackClass({ gap: "1" }), options.className))],
		Arr.map(meters, (row) => meterRow(h, row, options.hideLabels === true, figureSlot)),
	)
}
