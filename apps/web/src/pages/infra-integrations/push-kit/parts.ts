// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/** NevrLabs selfhost: the small parts the push platforms' pages share. */
import type { Html } from "effect/ui/html"
import { cn } from "@maple/ui/lib/utils"
import { StatusDot } from "@maple/views/kit/StatusDot"
import { VStack } from "@maple/views/kit/Stack"
import { Typography } from "@maple/views/kit/Typography"

/** A data table row: `DataTable`'s rows are bare, so a page's rows carry the rule and padding. */
export const DATA_TABLE_ROW = "border-b border-border-subtle px-4 py-2.5 last:border-0"

/** A large dot, named "up" or "down" for assistive tech. */
export const StateDot = <M>(h: Html.H<M>, isDown: boolean) =>
	StatusDot(h, { tone: isDown ? "crit" : "ok", size: "lg" }).attrs({
		"aria-hidden": "false",
		"aria-label": isDown ? "down" : "up",
	})

/** A labelled figure in a mobile card. */
export const Fact = <M>(h: Html.H<M>, label: string, value: string) =>
	VStack(h, { gap: "0", className: "min-w-0" }).children(
		Typography(h, { size: "2xs", tone: "soft" }).children(label),
		Typography(h, { size: "xs", mono: true, numeric: true, truncate: true }).children(value),
	)

/** A right-aligned value over its small note. */
export const TwoLine = <M>(
	h: Html.H<M>,
	value: string,
	sub: string,
	className: string,
	subTone: "soft" | "error" = "soft",
) =>
	VStack(h, { gap: "0", className: cn("items-end", className) }).children(
		Typography(h, { size: "xs", mono: true, numeric: true, className: "whitespace-nowrap" }).children(
			value,
		),
		Typography(h, {
			size: "2xs",
			tone: subTone,
			mono: true,
			numeric: true,
			className: "whitespace-nowrap",
		}).children(sub),
	)

/** Relative bars over a range (a flat series has none: it reads "steady"). */
export const sparkBars = (values: ReadonlyArray<number>, lo: number, hi: number): ReadonlyArray<number> =>
	values.map((v) => v - lo + (hi - lo) * 0.15 + 1)
