/**
 * Fork-only (PATCHES #11): informational groups never move the banner. Upstream pruned the rest of this suite (#3553).
 */
import { describe, expect, test } from "vitest";
import { makeComponent, makeSnapshot } from "@maple/status-page/fixtures";
import { component, statusPage } from "./test-pages";
import { statusReason, summarizePage } from "./derive";
import { downMonitor } from "../../../../kit/uptime/test-monitors";

describe("status page summary", () => {
	// Selfhost fork (PATCHES #11): informational groups never move the banner.
	test("informational outages stay visible without degrading the page banner", () => {
		const snapshot = makeSnapshot({
			components: [
				makeComponent(0),
				makeComponent(1, { group: "Informational · Dev & lab", status: "major_outage" }),
			],
		})
		const summary = summarizePage({ page: statusPage(), snapshot, incidents: [] })
		expect(summary.overall).toBe("operational")
		expect(summary.components).toHaveLength(2)
	})

})

describe("status reason", () => {

	// Selfhost fork (PATCHES #11): a down informational monitor reads degraded on its own.
	test("a down informational monitor's degraded row has no reason", () => {
		const down = downMonitor()
		const row = component(1, { group: "Informational · Dev & lab", monitor_id: down.id })
		expect(statusReason(row, [down], [])).toBeNull()
	})

})
