/**
 * Fork-only (PATCHES #38): a report the service refused is not a recorded diagnosis. Upstream pruned the rest of this suite (#3553).
 */
import { MAPLE_NATIVE_SESSION_ID_ATTR } from "@maple/domain/gen-ai";
import { InvestigationTransitionError } from "@maple/domain/http";
import { InvestigationId } from "@maple/primitives";
import { Effect, Schema } from "effect";
import { assert, describe, it } from "vitest";
import { MapleToolFailure } from "../mcp/tools/llm-tools";
import { type CompletionRun, SUBMIT_DIAGNOSIS } from "./completion";
import { diagnosisCompletion } from "./investigation";
import { makeRunUsage } from "./usage";

const SESSION_ATTRIBUTES = { [MAPLE_NATIVE_SESSION_ID_ATTR]: "session-1" }

const runFor = (partial = false): CompletionRun => ({
	turnId: "msg-1",
	usage: makeRunUsage(),
	modelName: "@cf/test/model",
	partial,
	sessionAttributes: SESSION_ATTRIBUTES,
	content: "record",
})

const sampleSubmission = () => ({
	summary: "Checkout latency doubled after the 14:00 deploy.",
	suspectedCause: "Regression in the payments client connection pool",
	severityAssessment: "high",
	affectedScope: "checkout-api, p95 across all regions",
	evidence: [{ traceIds: ["abc123def456"], note: "Pool saturation in the failing traces" }],
	suggestedActions: ["Roll back the 14:00 deploy"],
	confidence: "high",
})

describe("diagnosisCompletion", () => {

	/**
	 * A report the service refused (a newer pass owns the investigation) is not a recorded diagnosis.
	 * The pass that wrote it has to hear that, or it ends believing its report landed.
	 */
	it("answers a refused report with the refusal, and stays unsubmitted", async () => {
		const completion = diagnosisCompletion({ kind: "autonomous" }, () =>
			Effect.fail(
				new InvestigationTransitionError({
					message:
						"This investigation was restarted; a newer pass owns it, and this report was not recorded.",
					investigationId: Schema.decodeSync(InvestigationId)(
						"0f4d2c8e-0000-4000-8000-000000000051",
					),
					fromStatus: "investigating",
					toStatus: "diagnosed",
				}),
			),
		)?.(runFor())
		assert.isDefined(completion)
		const failure = await Effect.runPromise(
			Effect.flip(completion.handlers[SUBMIT_DIAGNOSIS](sampleSubmission())),
		)
		assert.instanceOf(failure, MapleToolFailure)
		assert.include(failure.message, "was not recorded")
		assert.isFalse(completion.submitted())
	})
})
