/**
 * The fork's infrastructure senders inside `sourceSnippets` (PATCHES #3, #18, #25, #26) ride beside upstream's
 * suite (#3816 re-added this file after #3553 pruned the earlier one).
 */
import { Array as Arr } from "effect"
import { expect, it } from "vitest"
import { ingestUrl } from "../../../../platform/ingest-url"
import { sourceSnippets } from "./snippets"

const idsOf = (platform: Parameters<typeof sourceSnippets>[0]) =>
	Arr.map(sourceSnippets(platform, "maple_pk_test", "Billing API"), (snippet) => snippet.id)

it.each(["nodejs", "python", "go", "java", "dotnet", "ruby", "rust"] as const)(
	"a %s source shows how to install and run its SDK, not only the environment",
	(platform) => expect(idsOf(platform)).toEqual(["env", "install", "sdk"]),
)

it("an AI Gateway source gives the URL and header its settings ask for", () => {
	expect(
		Arr.map(sourceSnippets("cloudflare_ai_gateway", "maple_pk_test", "Gateway"), (s) => s.code),
	).toEqual([`${ingestUrl}/v1/traces`, "Authorization: Bearer ***"])
})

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
