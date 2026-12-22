/**
 * How an autonomous turn's rows are settled when it stops without a report: after its phases, or
 * when an abort or a stale expiry cuts them short. The runner supplies the phases and the writes.
 */
import type { PrReviewFailureReason, PrReviewStatus } from "@maple/domain/http"
import { Effect, Option } from "effect"
import { nonInterruptCause } from "@maple/backend-platform/describe-cause"
import type { AutonomousOutcome } from "./autonomous-outcome"
import { abortReason, type TurnObservability } from "./turn-outcome"

/** What the investigation row records when the turn was stopped before its report. */
export const NO_DIAGNOSIS_INTERRUPTED =
	"interrupted: the run was stopped before it submitted a diagnosis; retry"
/** What the investigation row records when its pass filed nothing and nothing says why. */
export const NO_DIAGNOSIS_ERROR =
	"no_diagnosis: the agent ended its pass without submitting a diagnosis; retry"

/**
 * Why a pass that failed stopped, in the words its investigation records. Only the reasons an
 * autonomous pass raises on its own; the pull request's copy (`PR_REVIEW_FAILURE_COPY`) speaks of
 * reports and of OpenRouter, and an investigation's reader has none of that.
 */
const INVESTIGATION_FAILURE_COPY: ReadonlyMap<PrReviewFailureReason, string> = new Map([
	["time_limit", "the pass ran out of time before it submitted a diagnosis; retry"],
	[
		"step_limit",
		"the pass used up its tool-call or token allowance before it submitted a diagnosis; retry",
	],
	["context_limit", "the investigation did not fit in the model's context"],
	["stuck", "its tool calls kept failing, so the pass was stopped; retry"],
	["model_error", "the model provider returned an error; retry"],
	["provider_unavailable", "the model provider was unavailable or rate limited; retry"],
	[
		"service_misconfigured",
		"Maple could not use its own model provider; nothing is wrong with this investigation",
	],
	[
		"org_key_rejected",
		"the model provider rejected this organization's credential; an admin can replace it in the organization's model provider settings",
	],
	["org_key_no_credits", "this organization's model provider credential has run out of credits"],
	["agent_error", "the pass failed with an error; retry"],
])

const failureSentence = (reason: PrReviewFailureReason): Option.Option<string> =>
	Option.map(Option.fromUndefinedOr(INVESTIGATION_FAILURE_COPY.get(reason)), (copy) => `${reason}: ${copy}`)

/**
 * The investigation row's `error` for why its pass stopped: the reason's tag and its sentence when a
 * phase named one, `no_diagnosis` when nothing did. A rejected credential must not read as an agent
 * that chose not to submit (2026-12-14: every retry on one deployment ended in that sentence).
 */
export const investigationFailureError = (reason: PrReviewFailureReason | undefined): string =>
	Option.getOrElse(
		Option.flatMap(Option.fromUndefinedOr(reason), failureSentence),
		() => NO_DIAGNOSIS_ERROR,
	)
/** What the review's row says when a settling turn reads it: its status, `gone` with no row, `unreadable` when it could not be read. */
export type ReviewStanding = PrReviewStatus | "gone" | "unreadable"

/**
 * What a settling turn may do with the review it ran, by its row's standing. One still active is
 * this attempt's: the turn holds its session's slot, and a newer attempt's start cannot claim that
 * slot (its `start` fails its own row instead), so a `queued` row is this attempt's own start, never
 * acknowledged before a reset. A row that cannot be read is treated as active, as it always was.
 * `fenced` for a refused resume that found the row `running`: its writes then match `running` only,
 * since a submission still in flight from the evicted attempt may complete the row between the
 * read and the write.
 */
export const reviewOwnership = (
	standing: ReviewStanding,
	refusedResume: boolean,
): { readonly settle: boolean; readonly fenced: boolean } => ({
	settle: standing === "queued" || standing === "running" || standing === "unreadable",
	fenced: refusedResume && standing === "running",
})

/** What the reply row records when its turn was evicted: a reply is never started again. */
export const NO_REPLY_INTERRUPTED = "interrupted: the run was restarted before it submitted an answer"
/** How long a row write that settles an unfinished turn may take; it can run in a finalizer. */
const ROW_WRITE_TIMEOUT = "10 seconds"

/** The rows this turn owns, each with the write that marks it failed. */
export interface UnfinishedRows<EI, ER, EV> {
	readonly failInvestigation?: (error: string) => Effect.Effect<void, EI>
	readonly failReply?: Effect.Effect<void, ER>
	readonly failReview?: (reason: PrReviewFailureReason) => Effect.Effect<void, EV>
}

export const settleRow = <E>(write: Effect.Effect<void, E>, failed: string) =>
	write.pipe(
		Effect.timeout(ROW_WRITE_TIMEOUT),
		Effect.catchCauseFilter(nonInterruptCause, (cause) => Effect.logError(failed, cause)),
	)

/**
 * A turn the session gave up after an eviction. Nothing runs: the rows it owned are marked failed,
 * which is also what tells the pull request, since the dead fiber's own settling never ran.
 */
export const settleAbandoned = <ER, EV>(rows: {
	readonly failReply?: Effect.Effect<void, ER>
	readonly failReview?: Effect.Effect<void, EV>
}) =>
	Effect.gen(function* () {
		if (rows.failReview !== undefined)
			yield* settleRow(rows.failReview, "Could not record the abandoned review")
		if (rows.failReply !== undefined)
			yield* settleRow(rows.failReply, "Could not record the abandoned reply")
	})

/**
 * `settleAbandoned` for the rows a turn names: its review, its reply, or neither. Apart from the
 * runner so the choice of write, and what each is told, is testable without a turn's runtime.
 */
export const settleAbandonedTurn = <Org, ReviewId, ReplyId, ReviewError, ER, EV>(turn: {
	readonly orgId: Org
	readonly prReviewId: ReviewId | undefined
	readonly prReplyId: ReplyId | undefined
	readonly reviewInterrupted: ReviewError
	readonly failReview: (orgId: Org, id: ReviewId, error: ReviewError) => Effect.Effect<void, EV>
	readonly failReply: (orgId: Org, id: ReplyId, error: string) => Effect.Effect<void, ER>
}) =>
	settleAbandoned({
		...(turn.prReviewId === undefined
			? undefined
			: { failReview: turn.failReview(turn.orgId, turn.prReviewId, turn.reviewInterrupted) }),
		...(turn.prReplyId === undefined
			? undefined
			: { failReply: turn.failReply(turn.orgId, turn.prReplyId, NO_REPLY_INTERRUPTED) }),
	})

/**
 * A turn that could not get its model credential: the provider refused the exchange, could not be
 * reached, or the stored row carries both routes. Nothing runs. A turn the session still holds marks
 * its rows failed with the provider's own sentence, for whoever administers the organization's model
 * provider, and ends its message with the reason's own sentence instead: the caller is told what
 * went wrong in Maple's words, never in the provider's raw response text. One the session has
 * released writes nothing: its rows belong to the recovery turn that reclaims them, and a write by
 * status here could fail the attempt that replaced it.
 */
export const settleCredentialRefusal = <EI, ER, EV>(refusal: {
	readonly holdsTurn: boolean
	readonly reason: PrReviewFailureReason
	readonly message: string
	readonly observability: TurnObservability
	readonly failUnfinished: (
		reason: PrReviewFailureReason,
		investigationError: string,
	) => Effect.Effect<void, EI | ER | EV>
	readonly endTurn: (ending: { readonly reason: "error"; readonly error: string }) => void
}): Effect.Effect<void, EI | ER | EV> =>
	refusal.holdsTurn
		? Effect.gen(function* () {
				refusal.observability.outcome = "error"
				yield* refusal.failUnfinished(refusal.reason, `${refusal.reason}: ${refusal.message}`)
				refusal.observability.failureReason = `ModelCredential:${refusal.reason}`
				refusal.endTurn({ reason: "error", error: investigationFailureError(refusal.reason) })
			})
		: Effect.sync(() => {
				refusal.observability.outcome = "aborted"
			})

export const makeUnfinishedSettler = <EI, ER, EV>(options: {
	readonly outcome: AutonomousOutcome
	readonly signal: AbortSignal | undefined
	readonly observability: TurnObservability
	readonly rows: UnfinishedRows<EI, ER, EV>
}) => {
	const { outcome, signal, observability, rows } = options
	/** Not on a supersede: the newer head's review owns the row and marks it skipped itself. */
	const failUnfinished = (reason: PrReviewFailureReason, investigationError: string) =>
		Effect.gen(function* () {
			if (outcome.submitted()) return
			if (Option.contains(abortReason(signal), "superseded")) return
			if (rows.failInvestigation !== undefined) {
				observability.failureReason = "NoDiagnosis"
				yield* settleRow(
					rows.failInvestigation(investigationError),
					"Could not record the failed pass",
				)
			}
			if (rows.failReply !== undefined) {
				observability.failureReason = "NoReply"
				yield* settleRow(rows.failReply, "Could not record the failed reply")
			}
			if (rows.failReview !== undefined) {
				observability.failureReason = "NoReview"
				yield* Effect.annotateCurrentSpan("maple.pr_review.failure_reason", reason)
				yield* settleRow(rows.failReview(reason), "Could not record the failed review")
			}
		})

	/** An abort between or during phases still settles the rows: nothing else moves them off `running`. */
	const aborted = Effect.suspend(() => {
		observability.outcome = "aborted"
		return failUnfinished("interrupted", NO_DIAGNOSIS_INTERRUPTED)
	})

	return { failUnfinished, aborted }
}

/**
 * Run the phases, then settle exactly once: `settle` while the turn still holds its slot, else
 * `aborted`. Settling is uninterruptible, so an abort arriving then cannot settle the rows twice.
 */
export const runAutonomousTurn = <E, R, E2, R2>(options: {
	readonly phases: Effect.Effect<void, E, R>
	readonly settle: Effect.Effect<void, E2, R2>
	readonly aborted: Effect.Effect<void>
	readonly holdsTurn: () => boolean
}): Effect.Effect<void, E | E2, R | R2> =>
	Effect.uninterruptibleMask((restore) =>
		restore(options.phases).pipe(
			Effect.onInterrupt(() => options.aborted),
			Effect.andThen(Effect.suspend(() => (options.holdsTurn() ? options.settle : options.aborted))),
		),
	)
