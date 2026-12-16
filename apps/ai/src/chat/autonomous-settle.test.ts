import type { ChatAbortReason } from "@maple/domain/chat-session-stub"
import type { PrReviewFailureReason } from "@maple/domain/http"
import { Array as Arr, Deferred, Effect, Fiber, String as Str } from "effect"
import { assert, describe, it } from "vitest"
import { makeAutonomousOutcome } from "./autonomous-outcome"
import {
	NO_DIAGNOSIS_ERROR,
	NO_DIAGNOSIS_INTERRUPTED,
	makeUnfinishedSettler,
	runAutonomousTurn,
	NO_REPLY_INTERRUPTED,
	investigationFailureError,
	settleAbandoned,
	settleAbandonedTurn,
	settleCredentialRefusal,
	reviewOwnership,
} from "./autonomous-settle"
import { interruptOnAbort, makeTurnObservability } from "./turn-outcome"

/** A turn that owns all three rows, recording every write that marks one failed. */
const harness = () => {
	const controller = new AbortController()
	const outcome = makeAutonomousOutcome()
	const observability = makeTurnObservability()
	const writes: Array<string> = []
	const settler = makeUnfinishedSettler({
		outcome,
		signal: controller.signal,
		observability,
		rows: {
			failInvestigation: (error: string) =>
				Effect.sync(() => void writes.push(`investigation:${error}`)),
			failReply: Effect.sync(() => void writes.push("reply")),
			failReview: (reason: PrReviewFailureReason) =>
				Effect.sync(() => void writes.push(`review:${reason}`)),
		},
	})
	let holds = true
	const settle = settler.failUnfinished("no_report", "no diagnosis")
	return {
		outcome,
		observability,
		writes,
		release: () => {
			holds = false
		},
		abort: (reason: ChatAbortReason) => controller.abort(reason),
		/** The runner's wiring: the turn is interrupted when the session aborts it. */
		turn: (phases: Effect.Effect<void>, settleWith: Effect.Effect<void> = settle) =>
			runAutonomousTurn({
				phases,
				settle: settleWith,
				aborted: settler.aborted,
				holdsTurn: () => holds,
			}).pipe(interruptOnAbort(controller.signal, observability)),
	}
}

const INTERRUPTED_ROWS = [`investigation:${NO_DIAGNOSIS_INTERRUPTED}`, "reply", "review:interrupted"]

describe("runAutonomousTurn", () => {
	it("marks every row interrupted when the user aborts mid-phase", async () => {
		const turn = harness()
		const started = Deferred.makeUnsafe<void>()
		const fiber = Effect.runFork(
			turn.turn(Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never))),
		)
		await Effect.runPromise(Deferred.await(started))

		turn.abort("user")
		await Effect.runPromise(Fiber.await(fiber))

		assert.deepEqual(turn.writes, INTERRUPTED_ROWS)
	})

	it("leaves the rows alone when a newer commit supersedes the review", async () => {
		const turn = harness()
		const started = Deferred.makeUnsafe<void>()
		const fiber = Effect.runFork(
			turn.turn(Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never))),
		)
		await Effect.runPromise(Deferred.await(started))

		turn.abort("superseded")
		await Effect.runPromise(Fiber.await(fiber))

		assert.deepEqual(turn.writes, [])
	})

	it("marks the rows interrupted when the slot expired between phases", async () => {
		const turn = harness()

		await Effect.runPromise(turn.turn(Effect.sync(() => turn.release())))

		assert.deepEqual(turn.writes, INTERRUPTED_ROWS)
		assert.strictEqual(turn.observability.outcome, "aborted")
	})

	it("settles a turn that still holds its slot with its own failure, not as interrupted", async () => {
		const turn = harness()

		await Effect.runPromise(turn.turn(Effect.void))

		assert.deepEqual(turn.writes, ["investigation:no diagnosis", "reply", "review:no_report"])
		assert.strictEqual(turn.observability.outcome, undefined)
	})

	it("writes nothing for a turn whose report landed before the abort", async () => {
		const turn = harness()
		turn.outcome.record("pass", true)

		await Effect.runPromise(turn.turn(Effect.sync(() => turn.release())))

		assert.deepEqual(turn.writes, [])
	})

	it("finishes settling once when an abort arrives mid-settle", async () => {
		const turn = harness()
		const settling = Deferred.makeUnsafe<void>()
		const proceed = Deferred.makeUnsafe<void>()
		const settle = Deferred.succeed(settling, undefined).pipe(
			Effect.andThen(Deferred.await(proceed)),
			Effect.andThen(Effect.sync(() => void turn.writes.push("settled"))),
		)
		const fiber = Effect.runFork(turn.turn(Effect.void, settle))
		await Effect.runPromise(Deferred.await(settling))

		turn.abort("user")
		await Effect.runPromise(Deferred.succeed(proceed, undefined))
		await Effect.runPromise(Fiber.await(fiber))

		assert.deepEqual(turn.writes, ["settled"])
	})
})

describe("settleAbandoned", () => {
	it("fails the reply row of an evicted reply turn", async () => {
		const writes: Array<string> = []
		await Effect.runPromise(settleAbandoned({ failReply: Effect.sync(() => void writes.push("reply")) }))

		assert.deepEqual(writes, ["reply"])
	})

	it("still fails the reply when the review's write fails", async () => {
		const writes: Array<string> = []
		await Effect.runPromise(
			settleAbandoned({
				failReview: Effect.fail("the database is away"),
				failReply: Effect.sync(() => void writes.push("reply")),
			}),
		)

		assert.deepEqual(writes, ["reply"])
	})
})

describe("settleAbandonedTurn", () => {
	const calls = () => {
		const made: Array<ReadonlyArray<string>> = []
		const record =
			(write: string) =>
			(...args: ReadonlyArray<string>) =>
				Effect.sync(() => void made.push([write, ...args]))
		return { made, failReview: record("failReview"), failReply: record("failReply") }
	}

	it("fails an evicted reply turn's row once, with the interrupted message, and nothing else", async () => {
		const { made, failReview, failReply } = calls()
		await Effect.runPromise(
			settleAbandonedTurn({
				orgId: "org_1",
				prReviewId: undefined,
				prReplyId: "reply_1",
				reviewInterrupted: "review interrupted",
				failReview,
				failReply,
			}),
		)

		assert.deepEqual(made, [["failReply", "org_1", "reply_1", NO_REPLY_INTERRUPTED]])
	})

	it("fails an evicted review turn's row with the interrupted review error", async () => {
		const { made, failReview, failReply } = calls()
		await Effect.runPromise(
			settleAbandonedTurn({
				orgId: "org_1",
				prReviewId: "review_1",
				prReplyId: undefined,
				reviewInterrupted: "review interrupted",
				failReview,
				failReply,
			}),
		)

		assert.deepEqual(made, [["failReview", "org_1", "review_1", "review interrupted"]])
	})

	it("writes nothing for a turn that owns neither row", async () => {
		const { made, failReview, failReply } = calls()
		await Effect.runPromise(
			settleAbandonedTurn({
				orgId: "org_1",
				prReviewId: undefined,
				prReplyId: undefined,
				reviewInterrupted: "review interrupted",
				failReview,
				failReply,
			}),
		)

		assert.deepEqual(made, [])
	})
})

describe("an unfinished investigation's error", () => {
	it("stays `no_diagnosis` when the pass simply filed nothing", () => {
		assert.strictEqual(investigationFailureError(undefined), NO_DIAGNOSIS_ERROR)
		assert.strictEqual(investigationFailureError("no_report"), NO_DIAGNOSIS_ERROR)
		assert.match(NO_DIAGNOSIS_ERROR, /^no_diagnosis: /)
	})

	it("names why a pass that failed stopped, under its reason's own tag", () => {
		// 2026-12-14, Noovoleum: a provider that rejected the org's credential read as
		// "the agent ended its pass without submitting a diagnosis" on every retry.
		const rejected = investigationFailureError("org_key_rejected")
		assert.match(rejected, /^org_key_rejected: /)
		assert.include(rejected, "credential")
		assert.match(investigationFailureError("time_limit"), /^time_limit: /)
		assert.match(investigationFailureError("provider_unavailable"), /^provider_unavailable: /)
	})

	it("is what the settler writes on the investigation row, with the review kept to its tag", async () => {
		const writes: Array<string> = []
		const settler = makeUnfinishedSettler({
			outcome: makeAutonomousOutcome(),
			signal: undefined,
			observability: makeTurnObservability(),
			rows: {
				failInvestigation: (error: string) =>
					Effect.sync(() => void writes.push(`investigation:${error}`)),
				failReview: (reason: PrReviewFailureReason) =>
					Effect.sync(() => void writes.push(`review:${reason}`)),
			},
		})
		const reason = "org_key_rejected"

		await Effect.runPromise(settler.failUnfinished(reason, investigationFailureError(reason)))

		assert.lengthOf(writes, 2)
		assert.match(writes[0] ?? "", /^investigation:org_key_rejected: /)
		assert.notInclude(writes[0] ?? "", "without submitting a diagnosis")
		assert.strictEqual(writes[1], "review:org_key_rejected")
	})
})

describe("reviewOwnership", () => {
	const STANDING = ["running", "queued", "unreadable", "completed", "failed", "skipped", "gone"] as const

	it("lets a refused resume settle any review still active, fencing its writes at one found running", () => {
		assert.deepStrictEqual(
			Arr.map(STANDING, (standing) => reviewOwnership(standing, true)),
			[
				{ settle: true, fenced: true },
				// Its own start, never acknowledged: this turn holds the slot a newer attempt's start needs.
				{ settle: true, fenced: false },
				{ settle: true, fenced: false },
				{ settle: false, fenced: false },
				{ settle: false, fenced: false },
				{ settle: false, fenced: false },
				{ settle: false, fenced: false },
			],
		)
	})

	it("lets the session's settle run file and fail any review still active, unfenced, as it always did", () => {
		assert.deepStrictEqual(
			Arr.map(STANDING, (standing) => reviewOwnership(standing, false)),
			Arr.map(STANDING, (standing) => ({
				settle: standing === "running" || standing === "queued" || standing === "unreadable",
				fenced: false,
			})),
		)
	})
})

describe("settleCredentialRefusal", () => {
	const REFUSED = "Anthropic refused the workload identity exchange (HTTP 400): no rule matches"
	const setup = () => {
		const controller = new AbortController()
		const observability = makeTurnObservability()
		const writes: Array<string> = []
		const endings: Array<{ readonly reason: "error"; readonly error: string }> = []
		const settler = makeUnfinishedSettler({
			outcome: makeAutonomousOutcome(),
			signal: controller.signal,
			observability,
			rows: {
				failInvestigation: (error: string) =>
					Effect.sync(() => void writes.push(`investigation:${error}`)),
				failReview: (reason: PrReviewFailureReason) =>
					Effect.sync(() => void writes.push(`review:${reason}`)),
			},
		})
		return {
			observability,
			writes,
			endings,
			settle: (holdsTurn: boolean) =>
				settleCredentialRefusal({
					holdsTurn,
					reason: "org_key_rejected",
					message: REFUSED,
					observability,
					failUnfinished: settler.failUnfinished,
					endTurn: (ending) => void endings.push(ending),
				}),
		}
	}

	it("a held turn fails its rows with the provider's own sentence, and tells the caller the reason's", async () => {
		const { settle, observability, writes, endings } = setup()
		await Effect.runPromise(settle(true))
		assert.deepStrictEqual(writes, [
			`investigation:org_key_rejected: ${REFUSED}`,
			"review:org_key_rejected",
		])
		// The provider's words stay with the rows; the message carries Maple's sentence for the reason.
		assert.deepStrictEqual(endings, [
			{ reason: "error", error: investigationFailureError("org_key_rejected") },
		])
		assert.isFalse(Str.includes("Anthropic")(investigationFailureError("org_key_rejected")))
		assert.strictEqual(observability.outcome, "error")
		assert.strictEqual(observability.failureReason, "ModelCredential:org_key_rejected")
	})

	it("a turn the session released writes nothing: its rows belong to the recovery turn", async () => {
		const { settle, observability, writes, endings } = setup()
		await Effect.runPromise(settle(false))
		assert.deepStrictEqual(writes, [])
		assert.deepStrictEqual(endings, [])
		assert.strictEqual(observability.outcome, "aborted")
	})
})
