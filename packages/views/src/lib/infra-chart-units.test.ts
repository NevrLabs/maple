/**
 * Fork-only (PATCHES #28): figures with a unit beside the percents. Upstream pruned the rest of this suite (#3553).
 */
import { describe, expect, it } from "vitest";
import { formatValueWithUnit } from "./infra-chart-units";

describe("formatValueWithUnit", () => {
	it("reads billed storage in decimal units, memory in binary", () => {
		expect(formatValueWithUnit(100e9, "storage_bytes")).toBe("100 GB")
		expect(formatValueWithUnit(100e9, "bytes")).toBe("93.1 GB")
	})
})
