/**
 * Fork-only (PATCHES #33, #35): PlanetScale absolute storage, the dashboard's workload metrics and cluster SKUs. Upstream pruned the rest of this suite (#3553).
 */
import { describe, expect, it } from "vitest";
import { BASE_METRICS_BY_KIND, apiMetricRows, apiMetricsFor, clusterMetricRows, parseCpuCores, type ApiMetricBranch, type ApiMetricSeries } from "./api-metrics";
import { Array as Arr } from "effect";

const postgres: ApiMetricBranch = {
	organization: "acme",
	database: "ledger",
	kind: "postgresql",
	branch: "main",
	branchId: "br_1",
	serviceName: "PlanetScale (acme)",
}

const T0 = 1_792_797_840
const window = { fromSeconds: T0, untilSeconds: T0 + 60 }

const valuesOf = (rows: ReturnType<typeof apiMetricRows>, name: string) =>
	Arr.map(
		Arr.filter(rows, (row) => row.metric_name === name),
		(row) => row.value,
	)

describe("apiMetricRows", () => {

	it("lands the dashboard's workload series under planetscale_api_* names on both products", () => {
		const response: ApiMetricSeries = {
			series: [
				{ metric: "queries", label: "Queries", points: [[T0, 42]] },
				{ metric: "rows_read", label: "Rows read", points: [[T0, 9000]] },
				{ metric: "latency_p99", label: "p99", points: [[T0, 18.2]] },
			],
		}
		for (const kind of ["postgresql", "mysql"]) {
			const rows = apiMetricRows({ ...postgres, kind }, response, window)
			expect(valuesOf(rows, "planetscale_api_queries")).toEqual([42])
			expect(valuesOf(rows, "planetscale_api_rows_read")).toEqual([9000])
			expect(valuesOf(rows, "planetscale_api_latency_p99_ms")).toEqual([18.2])
			expect(valuesOf(rows, "queries")).toEqual([])
		}
	})
})

describe("clusterMetricRows", () => {
	it("emits the SKU's vCPU and RAM with the cluster name as an attribute", () => {
		const rows = clusterMetricRows(postgres, window, { name: "PS-40", cpuCores: 0.5, ramBytes: 4e9 })
		expect(Arr.map(rows, (row) => row.metric_name)).toEqual([
			"planetscale_cluster_cpu_cores",
			"planetscale_cluster_ram_bytes",
		])
		expect(rows[0]?.value).toBe(0.5)
		expect(rows[0]?.metric_attributes["planetscale_cluster_name"]).toBe("PS-40")
		expect(rows[1]?.value).toBe(4e9)
		expect(rows[1]?.metric_unit).toBe("By")
	})

	it("covers every minute of a backfill window", () => {
		const rows = clusterMetricRows(
			postgres,
			{ fromSeconds: T0, untilSeconds: T0 + 180 },
			{
				name: "PS-40",
				cpuCores: 0.5,
				ramBytes: 4e9,
			},
		)
		expect(Arr.filter(rows, (row) => row.metric_name === "planetscale_cluster_cpu_cores")).toHaveLength(3)
	})

	it("reads nothing without a SKU or with an unusable one", () => {
		expect(clusterMetricRows(postgres, window, null)).toEqual([])
		expect(clusterMetricRows(postgres, window, { name: "?", cpuCores: null, ramBytes: null })).toEqual([])
	})
})

describe("parseCpuCores", () => {
	it("reads fractions and whole numbers, junk as null", () => {
		expect(parseCpuCores("1/8")).toBe(0.125)
		expect(parseCpuCores("1/2")).toBe(0.5)
		expect(parseCpuCores("2")).toBe(2)
		expect(parseCpuCores("")).toBe(null)
		expect(parseCpuCores("fast")).toBe(null)
		expect(parseCpuCores("0")).toBe(null)
	})
})

describe("BASE_METRICS_BY_KIND", () => {
	it("is the fallback the poll retries with: a strict subset of the full list", () => {
		for (const kind of ["postgresql", "mysql"] as const) {
			const full = apiMetricsFor(kind)
			for (const name of BASE_METRICS_BY_KIND[kind]) {
				expect(full).toContain(name)
			}
			expect(BASE_METRICS_BY_KIND[kind].length).toBeLessThan(full.length)
		}
		// The expansion names PlanetScale serves only for Postgres never reach a Vitess poll.
		expect(apiMetricsFor("mysql")).not.toContain("planetscale_pods_iops_total")
	})
})
