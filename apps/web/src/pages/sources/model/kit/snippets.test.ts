/**
 * Fork-only: the fork's infrastructure senders inside `sourceSnippets` (PATCHES #3, #18, #25, #26). Upstream pruned the rest of this suite (#3553).
 */
import { Array as Arr } from "effect";
import { describe, expect, it } from "vitest";
import { sourceSnippets } from "./snippets";

describe("sourceSnippets", () => {

	it("puts the token where each infrastructure sender reads it", () => {
		const [pvesh] = sourceSnippets("proxmox", "maple_src_pve", "Proxmox")
		expect(pvesh?.code).toContain(`'{"Authorization":"Bearer %s"}' 'maple_src_pve'`)
		expect(pvesh?.code).toContain("--type opentelemetry")
		const [atlas] = sourceSnippets("mongodb_atlas", "maple_src_atlas", "Atlas")
		expect(atlas?.code).toContain('Authorization: "Bearer maple_src_atlas"')
		expect(atlas?.code).toContain("http_sd_configs")
		expect(Arr.map(sourceSnippets("postgresql", "maple_src_pg", "PG"), (s) => s.id)).toEqual([
			"role",
			"collector",
		])
		const [twilio] = sourceSnippets("twilio", "maple_src_twilio", "Twilio")
		expect(twilio?.code).toContain('MAPLE_TWILIO_TOKEN: "maple_src_twilio"')
	})

})
