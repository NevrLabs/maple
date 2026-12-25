// NevrLabs selfhost: the cron matcher behind the Bun alerting scheduler (alerting.ts).

import { Array as A, Number as Num, String as S } from "effect"

/** Minimal 5-field cron matcher for the fixed schedules alerting declares (*, *\/n, a-b/n, n, a,b). */
const fieldMatches = (field: string, value: number) =>
	A.some(S.split(field, ","), (part) => {
		const [range, stepRaw] = S.split(part, "/")
		const step = stepRaw === undefined ? 1 : Number(stepRaw)
		const bounds =
			range === "*"
				? [0, Number.POSITIVE_INFINITY]
				: S.includes("-")(range)
					? A.map(S.split(range, "-"), (n) => Number(n))
					: [Number(range), stepRaw === undefined ? Number(range) : Number.POSITIVE_INFINITY]
		const lo = bounds[0] ?? 0
		const hi = bounds[1] ?? Number.POSITIVE_INFINITY
		return value >= lo && value <= hi && Num.remainder(Num.subtract(value, lo), step) === 0
	})

export const cronMatches = (cron: string, d: Date) => {
	const fields = S.split(cron, " ")
	if (fields.length < 5) return false
	const [min, hour, dom, mon, dow] = fields
	return (
		fieldMatches(min, d.getUTCMinutes()) &&
		fieldMatches(hour, d.getUTCHours()) &&
		fieldMatches(dom, d.getUTCDate()) &&
		fieldMatches(mon, Num.increment(d.getUTCMonth())) &&
		fieldMatches(dow, d.getUTCDay())
	)
}
