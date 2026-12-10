/** The review sheet's states, as answers both sheet versions are drawn from. */
import type { CodeReviewCiRunsResponse, CodeReviewDetail } from "@maple/domain/http"
import type { Answer } from "../analytics/states"
import { DETAIL } from "./fixture-data"

export type SheetAnswers = Readonly<{
	/** The review's read; absent keeps it loading. */
	detail?: Answer<CodeReviewDetail> | undefined
	/** The pull request's CI runs; absent keeps them loading. */
	runs?: Answer<CodeReviewCiRunsResponse> | undefined
	/** The host tab's time preset, which the sheet's links keep. */
	timePreset?: string | undefined
}>

const detail = { ok: DETAIL } as const