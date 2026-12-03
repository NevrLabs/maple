import { ListPodsResponse } from "@maple/domain/http"
import { formatPercent } from "@maple/ui/lib/format"
import type { HtmlBuilder } from "foldkit/html"
import { expect as expectView, given, role, scene, selector, text, within } from "foldkit/scene"
import { Option, Schema } from "effect"
import { describe, test } from "vitest"
import type { PodRow } from "./pod-data"
import { podTable } from "./pod-table"

// PATCHES #28: the saturation meters carry the figures their percents divide.

const GIB = 1024 ** 3
const NOW = Date.parse("2026-10-01T12:00:00Z")

const pod = (podName: string): PodRow => ({
	podName,
	namespace: "shop",
	nodeName: "node-1",
	clusterName: "prod",
	environment: "production",
	deploymentName: "payment-svc",
	statefulsetName: "",
	daemonsetName: "",
	jobName: "",
	qosClass: "Burstable",
	podUid: `uid-${podName}`,
	computeType: "",
	lastSeen: "2026-10-01 12:00:00",
	cpuUsage: 0.3,
	cpuLimitPct: 0.15,
	memoryLimitPct: 0.4,
	cpuRequestPct: 0.3,
	memoryRequestPct: 0.5,
	cpuUsagePeak: 0.39,
	cpuLimitPctPeak: 0.39 / 2.1,
	memoryLimitPctPeak: 0.5,
	saturation: 0.5,
	memoryBytesPeak: 0,
	memoryLimitBytes: 0,
	cpuLimitCores: 0,
})

const podView = (model: ReadonlyArray<PodRow>, h: HtmlBuilder<never>) =>
	podTable(h, model, {
		sortBy: "saturation",
		sortDir: "desc",
		timeSearch: {},
		isWaiting: false,
		referenceTime: "2026-10-01T12:00:00Z",
		nowMs: NOW,
		timeZone: "UTC",
		restarts: Option.none(),
	})

const inert = <T>(model: T) => ({ model, commands: [] })

describe("pod table figures", () => {
	test("a pod with limits shows peak cores and bytes of its limits; one without limits, its usage alone", () => {
		// 2.1 cores and 1 GiB of limit: the 0.39-core, 512 MiB peaks.
		const limited: PodRow = {
			...pod("limited"),
			cpuLimitCores: 2.1,
			memoryLimitBytes: GIB,
			memoryBytesPeak: 0.5 * GIB,
		}
		// No limits: the kubelet sends no limit shares, so only the used figures exist.
		const unbounded: PodRow = {
			...pod("unbounded"),
			cpuLimitPctPeak: 0,
			memoryLimitPctPeak: 0,
			saturation: 0,
			memoryBytesPeak: 0.25 * GIB,
		}
		scene(
			{ update: inert, view: podView },
			given([limited, unbounded, pod("unsent")]),
			expectView(within(role("link", { name: /limited/ }), text("0.39 / 2.1 cores"))).toExist(),
			expectView(within(role("link", { name: /limited/ }), text("512 MB / 1.0 GB"))).toExist(),
			expectView(within(role("link", { name: /unbounded/ }), text("0.39 cores"))).toExist(),
			expectView(within(role("link", { name: /unbounded/ }), text("256 MB"))).toExist(),
			// No memory bytes were sent for this one: no invented "0 B", but its lane is kept.
			expectView(within(role("link", { name: /unsent/ }), text("B"))).not.toExist(),
			expectView(
				within(role("link", { name: /unsent/ }), selector('[data-slot="meter-figure"]')),
			).toExist(),
		)
	})

	test("a response from an API image built without the figure fields still shows the percents", () => {
		const olderApiJson =
			'{"totalCount":1,"data":[{"podName":"older","namespace":"shop","nodeName":"n","clusterName":"c",' +
			'"environment":"e","deploymentName":"d","statefulsetName":"","daemonsetName":"","jobName":"",' +
			'"qosClass":"Burstable","podUid":"u","computeType":"","lastSeen":"2026-10-01 12:00:00","cpuUsage":0.3,' +
			'"cpuLimitPct":0.15,"memoryLimitPct":0.4,"cpuRequestPct":0.3,"memoryRequestPct":0.5,"cpuUsagePeak":0.39,' +
			'"cpuLimitPctPeak":0.2,"memoryLimitPctPeak":0.5,"saturation":0.5}]}'
		const decoded = Schema.decodeSync(Schema.fromJsonString(ListPodsResponse))(olderApiJson)
		scene(
			{ update: inert, view: podView },
			given(decoded.data),
			expectView(within(role("link", { name: /older/ }), text(formatPercent(0.5)))).toExist(),
			expectView(within(role("link", { name: /older/ }), text("GB"))).not.toExist(),
		)
	})
})
