/** The Evals tab's states, as answers both page versions are drawn from. */
import { type LoadFailure, toLoadFailure } from "@maple/views/data/load-failure"

/** A read's answer: its value, or its failure. */
export type Answer<A> = Readonly<{ ok: A }> | Readonly<{ failed: LoadFailure }>

export const failure = toLoadFailure(new Error("The warehouse is down"))
