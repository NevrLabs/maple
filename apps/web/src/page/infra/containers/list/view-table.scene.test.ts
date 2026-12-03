import { ListContainersResponse } from "@maple/domain/http"
import { formatPercent } from "@maple/ui/lib/format"
import type { HtmlBuilder } from "foldkit/html"
import { expect as expectView, given, role, scene, text, within } from "foldkit/scene"
import { Schema } from "effect"
import { describe, test } from "vitest"
import type { Message } from "./message"
import type { ContainerRow } from "./model"
import { containerTable } from "./view-table"

// PATCHES #28: the memory meter carries the bytes its percent divides.

const GIB = 1024 ** 3
const NOW = Date.parse("2026-10-01T12:00:00Z")

const container = (containerName: string): ContainerRow => ({
	containerName,
	hostName: "maple",
	containerId: "c0ffee",
	imageName: "maple/api",
	composeProject: "maple",
	composeService: containerName,
	runtime: "docker",
	environment: "homelab",
	lastSeen: "2026-10-01 12:00:00",
	cpuPct: 0.01,
	memoryPct: 0.3,
	cpuPctPeak: 0.02,
	memoryPctPeak: 0.5,
	cpuLimitCores: 0,
	uptimeSeconds: 3_600,
	saturation: 0.5,
	memoryBytesPeak: 0,
	memoryLimitBytes: 0,
})

const containerView = (model: ReadonlyArray<ContainerRow>, h: HtmlBuilder<Message>) =>
	containerTable(h, model, {
		sortBy: "saturation",
		sortDir: "desc",
		isWaiting: false,
		referenceTime: "2026-10-01T12:00:00Z",
		nowMs: NOW,
		timeZone: "UTC",
	})

const inert = <T>(model: T) => ({ model, commands: [] })

describe("container table figures", () => {
	test("memory shows the peak bytes of the limit it divides; a container without counters shows none", () => {
		const sized: ContainerRow = {
			...container("sized"),
			memoryBytesPeak: 0.5 * GIB,
			memoryLimitBytes: GIB,
		}
		scene(
			{ update: inert, view: containerView },
			given([sized, container("unsent")]),
			expectView(within(role("link", { name: /sized/ }), text("512 MB / 1.0 GB"))).toExist(),
			expectView(within(role("link", { name: /unsent/ }), text("GB"))).not.toExist(),
		)
	})

	test("a response from an API image built without the figure fields still shows the percents", () => {
		const olderApiJson =
			'{"totalCount":1,"data":[{"containerName":"older","hostName":"maple","containerId":"c","imageName":"i",' +
			'"composeProject":"p","composeService":"s","runtime":"docker","environment":"e",' +
			'"lastSeen":"2026-10-01 12:00:00","cpuPct":0.01,"memoryPct":0.3,"cpuPctPeak":0.02,"memoryPctPeak":0.5,' +
			'"cpuLimitCores":0,"uptimeSeconds":3600,"saturation":0.5}]}'
		const decoded = Schema.decodeSync(Schema.fromJsonString(ListContainersResponse))(olderApiJson)
		scene(
			{ update: inert, view: containerView },
			given(decoded.data),
			expectView(within(role("link", { name: /older/ }), text(formatPercent(0.5)))).toExist(),
			expectView(within(role("link", { name: /older/ }), text("GB"))).not.toExist(),
		)
	})
})
