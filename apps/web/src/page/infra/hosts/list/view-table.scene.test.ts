import { ListHostsResponse } from "@maple/domain/http"
import { formatPercent } from "@maple/ui/lib/format"
import type { HtmlBuilder } from "foldkit/html"
import { click, expect as expectView, given, role, scene, selector, text, within } from "foldkit/scene"
import { Schema } from "effect"
import { describe, test } from "vitest"
import type { HostRow } from "./model"
import { hostTable } from "./view-table"

// Rows are cached per host: a second frame must still show what changed and keep what did not.

type Model = ReadonlyArray<HostRow>
type Message = Readonly<{ _tag: "Refetched" }>
const Refetched: Message = { _tag: "Refetched" }

const host = (hostName: string, cpuPct: number): HostRow => ({
	hostName,
	osType: "linux",
	hostArch: "amd64",
	cloudProvider: "aws",
	lastSeen: "2026-10-01 12:00:00",
	cpuPct,
	memoryPct: 0.2,
	diskPct: 0.2,
	load15: 0.5,
	// No `system.cpu.logical.count` and no memory bytes: the row shows percents only.
	cpuCores: 0,
	memoryUsedBytes: 0,
	memoryTotalBytes: 0,
	diskUsedBytes: 0,
	diskTotalBytes: 0,
})

const GIB = 1024 ** 3
const steady = host("steady", 0.11)
const first: Model = [host("busy", 0.42), steady]
// A refetch: `busy` is a new row with new values, `steady` the same row.
const refetched: Model = [host("busy", 0.87), steady]

const view = (model: Model, h: HtmlBuilder<Message>) =>
	h.div(
		[],
		[
			h.button([h.OnClick(Refetched)], ["Refetch"]),
			hostTable(h, model, {
				nowMs: Date.parse("2026-10-01T12:00:00Z"),
				timeZone: "UTC",
				isWaiting: false,
				sort: { key: null, dir: "desc" },
				onSort: () => Refetched,
			}),
		],
	)

describe("hostTable", () => {
	test("a refetched host re-renders its new values while an unchanged row stays", () => {
		scene(
			{ update: (_model: Model, _message: Message) => ({ model: refetched, commands: [] }), view },
			given(first),
			expectView(within(role("link", { name: /busy/ }), text(formatPercent(0.42)))).toExist(),
			click(role("button", { name: "Refetch" })),
			expectView(within(role("link", { name: /busy/ }), text(formatPercent(0.87)))).toExist(),
			expectView(within(role("link", { name: /busy/ }), text(formatPercent(0.42)))).not.toExist(),
			expectView(within(role("link", { name: /steady/ }), text(formatPercent(0.11)))).toExist(),
		)
	})

	test("a host that reported cores and memory shows the figures beside the percents; one that did not shows none", () => {
		// 8 cores, 16 GiB, a 100 GiB disk: 42% busy is 3.36 cores; 20% used is 3.2 of 16.0 GB and 20 of 100.
		const sized: HostRow = {
			...host("sized", 0.42),
			cpuCores: 8,
			memoryUsedBytes: 0.2 * 16 * GIB,
			memoryTotalBytes: 16 * GIB,
			diskUsedBytes: 0.2 * 100 * GIB,
			diskTotalBytes: 100 * GIB,
		}
		scene(
			{ update: (_model: Model, _message: Message) => ({ model: refetched, commands: [] }), view },
			given([sized, steady]),
			expectView(within(role("link", { name: /sized/ }), text("3.36 / 8 cores"))).toExist(),
			expectView(within(role("link", { name: /sized/ }), text("3.2 GB / 16.0 GB"))).toExist(),
			expectView(within(role("link", { name: /sized/ }), text("20.0 GB / 100 GB"))).toExist(),
			expectView(within(role("link", { name: /steady/ }), text("cores"))).not.toExist(),
			expectView(within(role("link", { name: /steady/ }), text("GB"))).not.toExist(),
			// It still keeps the (empty) figure lane, so its bars are as long as its neighbours'.
			expectView(within(role("link", { name: /steady/ }), selector('[data-slot="meter-figure"]'))).toExist(),
		)
	})

	test("a response from an API image built without the figure fields still shows the percents", () => {
		// The three fields are optional keys: the web and API images are tagged separately. This is the JSON an
		// API image built before them sends.
		const olderApiJson =
			'{"data":[{"hostName":"older","osType":"linux","hostArch":"amd64","cloudProvider":"aws",' +
			'"lastSeen":"2026-10-01 12:00:00","cpuPct":0.42,"memoryPct":0.2,"diskPct":0.2,"load15":0.5}]}'
		const decoded = Schema.decodeSync(Schema.fromJsonString(ListHostsResponse))(olderApiJson)
		scene(
			{ update: (_model: Model, _message: Message) => ({ model: refetched, commands: [] }), view },
			given(decoded.data),
			expectView(within(role("link", { name: /older/ }), text(formatPercent(0.42)))).toExist(),
			expectView(within(role("link", { name: /older/ }), text("cores"))).not.toExist(),
			expectView(within(role("link", { name: /older/ }), text("GB"))).not.toExist(),
		)
	})
})
