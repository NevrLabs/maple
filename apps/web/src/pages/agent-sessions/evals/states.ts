/** The Evals tab's states, as answers both page versions are drawn from. */
import type { AiEvaluatorSummary } from "@maple/domain/http"
import { type LoadFailure, toLoadFailure } from "@maple/views/data/load-failure"
import type { AgentSessionEvalsSearch } from "../../../route/search"

/** A read's answer: its value, or its failure. */
export type Answer<A> = Readonly<{ ok: A }> | Readonly<{ failed: LoadFailure }>

export const failure = toLoadFailure(new Error("The warehouse is down"))

export type EvalsAnswers = Readonly<{
	search?: typeof AgentSessionEvalsSearch.Type | undefined
	/** The evaluators read; absent keeps it loading. */
	evaluators?: Answer<ReadonlyArray<AiEvaluatorSummary>> | undefined
}>

/** One evaluator with no verdicts and no values: its pass rate and mean read as a dash. */