import { describe, expect, it } from "vitest"

import { compileUnsafe } from "@maple-dev/effect-orm/clickhouse"
import { planetscaleBranchInfraTimeseriesSQL } from "./planetscale-infra"
import { OrgId } from "@maple/domain"

describe("planetscaleBranchInfraTimeseriesSQL", () => {
	it("scopes the same rollup to a single branch", () => {
		const { sql } = compileUnsafe(planetscaleBranchInfraTimeseriesSQL(), {
			orgId: OrgId.make("org_1"),
			startTime: "2026-07-02 00:00:00.000",
			endTime: "2026-07-03 00:00:00.000",
			bucketSeconds: 300,
			database: "main-db",
			branch: "pr-246",
		})
		expect(sql).toContain(
			"coalesce(nullIf(metrics_gauge.Attributes['planetscale_database_name'], ''), metrics_gauge.Attributes['planetscale_database']) = 'main-db'",
		)
		expect(sql).toContain(
			"coalesce(nullIf(metrics_gauge.Attributes['planetscale_branch_name'], ''), metrics_gauge.Attributes['planetscale_branch']) = 'pr-246'",
		)
		expect(sql).toContain("GROUP BY bucket")
		expect(sql).toContain("ORDER BY bucket ASC")
	})
})
import { describe, expect, it } from "vitest";
import { compileUnsafe } from "@maple-dev/effect-orm/clickhouse";
import { planetscaleInfraTimeseriesSQL } from "./planetscale-infra";

// Fork-only cases follow; the cases above are upstream's (apps/selfhost/PATCHES.md).
describe("planetscaleInfraTimeseriesSQL", () => {
	it("aligns branches per (branch, bucket) before summing them", () => {
		const { sql } = compileUnsafe(planetscaleInfraTimeseriesSQL(), {
			orgId: OrgId.make("org_1"),
			startTime: "2026-07-02 00:00:00.000",
			endTime: "2026-07-03 00:00:00.000",
			bucketSeconds: 300,
			database: "main-db",
		})
		expect(sql).toContain("FROM metrics_gauge")
		expect(sql).toContain(
			"coalesce(nullIf(metrics_gauge.Attributes['planetscale_database_name'], ''), metrics_gauge.Attributes['planetscale_database']) = 'main-db'",
		)
		// Three levels: raw points -> per (branch, bucket) -> per bucket. Branches do
		// not sample at the same instants, so raw timestamps must never be summed
		// across branches directly.
		expect(sql).toContain("GROUP BY t, branch")
		expect(sql).toContain("toStartOfInterval")
		expect(sql).toContain("GROUP BY branch, bucket")
		expect(sql).toContain("GROUP BY bucket")
		expect(sql).toContain("sum(branchBuckets.connectionsAvg)")
		expect(sql).toContain("sum(branchBuckets.queriesAvg)")
		expect(sql).toContain("max(branchBuckets.cpuMax)")
		expect(sql).toContain("ORDER BY bucket ASC")
	})
	it("gates each metric by its own sample count, never a sibling's", () => {
		const { sql } = compileUnsafe(planetscaleInfraTimeseriesSQL(), {
			orgId: OrgId.make("org_1"),
			startTime: "2026-07-02 00:00:00.000",
			endTime: "2026-07-03 00:00:00.000",
			bucketSeconds: 300,
			database: "main-db",
		})
		// A timestamp with queries but no latency must not average latency as 0 ms:
		// each metric averages only over timestamps whose own count is positive.
		expect(sql).toContain("avgIf(points.queriesAt, points.queriesN > 0)")
		// The latency family gates at the web layer via latencySamples (L2's max is unguarded),
		// so an absent series reads as a gap, never as 0 ms.
		expect(sql).toContain("sum(branchBuckets.latencyPts) AS latencySamples")
		expect(sql).toContain("max(branchBuckets.latencyP99)")
		expect(sql).toContain("avgIf(points.iopsAt, points.iopsN > 0)")
		// An outer alias equal to an inner column makes ClickHouse nest aggregates (code 184).
		expect(sql).toContain("sum(branchBuckets.walPts) AS walSamples")
		expect(sql).toContain("planetscale_api_latency_p99_ms")
	})
})
