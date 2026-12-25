// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
// NevrLabs selfhost: /infra/proxmox reads and the drawn page (PATCHES #3, #14, #28).
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { Array as Arr, Effect, type Scope } from "effect"
import { rawSqlIssue } from "@maple/domain/raw-sql"
import { describe, expect, it, test } from "vitest"
import { DESKTOP_MEDIA, fixtureNativeContext } from "../../../context"
import {
	assembleSnapshot,
	BACKUPS_SQL,
	GUEST_OWNERS_SQL,
	GUESTS_SQL,
	JOBS_SQL,
	LAST_SEEN_SQL,
	NODES_SQL,
	PRESENCE_SQL,
	STORAGE_META_SQL,
	STORAGE_SQL,
	withLastReports,
} from "../model/proxmox/data"
import type { ProxmoxSnapshot } from "../model/proxmox/model"
import { Component } from "effect/ui"
import { Navigate } from "../../../app-requests"
import { ProxmoxPageNoDeps, type ProxmoxProps, shownGuests } from "./ProxmoxPage"

const run = <E>(steps: Effect.Effect<void, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(steps))
const props = (search: (typeof ProxmoxProps.Type)["search"] = {}) => ({
	search,
	context: fixtureNativeContext({ orgId: "org_acme", timeZone: "UTC" }),
	media: DESKTOP_MEDIA,
})

const NOW = 1_793_600_000_000

const nodeRow = (name: string, lastSeenMs = NOW - 5_000) => ({
	name,
	cluster: "FxCluster",
	version: "9.2.21",
	cpu: 0.25,
	cpus: 8,
	load1: 1.5,
	memUsed: 30e9,
	arc: 2e9,
	memTotal: 48e9,
	swapUsed: 1e9,
	swapTotal: 8e9,
	rootUsed: 20e9,
	rootTotal: 300e9,
	uptime: 600_000,
	lastSeenMs,
	cpuRaw: Array.from({ length: 30 }, (_, i) => i / 100),
})
const guestRow = (vmid: string, name: string, node: string, uptime: number, cpu = 0.1) => ({
	vmid,
	name,
	type: "lxc",
	node,
	uptime,
	cpu,
	cpus: 2,
	mem: 1e9,
	maxmem: 2e9,
	disk: 4e9,
	maxdisk: 8e9,
	netIn: 1200,
	netOut: 900,
	diskRead: 0,
	diskWrite: 0,
})

/** Raw-SQL rows as the API returns them (numbers as numbers, flags as 0/1). */
const snapshot = (overrides: Partial<Parameters<typeof assembleSnapshot>[0]> = {}): ProxmoxSnapshot =>
	assembleSnapshot({
		nowMs: NOW,
		nodes: [nodeRow("akasha"), nodeRow("thinkcentre-01")],
		guests: [
			guestRow("101", "adguard", "akasha", 1000, 0.05),
			guestRow("130", "maple", "akasha", 2000, 0.4),
			guestRow("105", "nocodb", "thinkcentre-01", 0),
		],
		storage: [
			{ name: "DeepVault", nodes: ["akasha", "thinkcentre-01"], shared: 1, used: 8e11, total: 1e12 },
		],
		storageMeta: [{ name: "DeepVault", type: "nfs", shared: 1, snapshotMs: NOW - 60_000 }],
		backups: [
			{
				vmid: "130",
				storage: "DeepVault",
				ctime: (NOW - 3_600_000) / 1000,
				size: 1.8e9,
				sizeKnown: 1,
				format: "lxc",
				protected: 0,
				snapshotMs: NOW - 60_000,
			},
			{
				vmid: "999",
				storage: "DeepVault",
				ctime: (NOW - 90 * 86_400_000) / 1000,
				size: 0,
				sizeKnown: 0,
				format: "qemu",
				protected: 0,
				snapshotMs: NOW - 60_000,
			},
		],
		jobs: [
			{
				id: "backup-maple130",
				schedule: "01:45",
				storage: "DeepVault",
				vmids: "130",
				enabled: 1,
				comment: "",
				snapshotMs: NOW - 60_000,
			},
		],
		...overrides,
	})

describe("proxmox route", () => {
	it("every query passes the raw-SQL validator the warehouse applies", () => {
		for (const sql of [
			NODES_SQL,
			LAST_SEEN_SQL,
			GUEST_OWNERS_SQL,
			GUESTS_SQL,
			STORAGE_SQL,
			BACKUPS_SQL,
			JOBS_SQL,
			STORAGE_META_SQL,
			PRESENCE_SQL,
		])
			expect(rawSqlIssue(sql)).toBeNull()
	})

	it("raw-SQL rows assemble into the snapshot the view draws", () => {
		const data = snapshot()
		expect(data.cluster).toBe("FxCluster")
		expect(data.pveVersion).toBe("9.2.21")
		expect(data.nodes[0]?.cpuSpark).toHaveLength(28)
		expect(Arr.map(data.guests, (guest) => guest.status)).toEqual(["running", "running", "stopped"])
		expect(data.storage[0]).toMatchObject({ type: "nfs", shared: true })
		expect(data.backups[0]).toMatchObject({ ctime: NOW - 3_600_000, sizeKnown: true })
		expect(data.backups[1]?.sizeKnown).toBe(false)
		expect(data.backupJobs[0]?.enabled).toBe(true)
		expect(data.backupsAsOfMs).toBe(NOW - 60_000)
	})

	test("live: node cards, guests and storage render, and no lab toolbar", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({}))
					s.loaded("snapshot", snapshot())
					s.expect(Locator.text("FxCluster · PVE 9.2.21 · 2 nodes, 3 guests")).toExist()
					s.expect(HtmlLocator.role("button", { name: /akasha/ })).toExist()
					s.expect(Locator.text("adguard")).toExist()
					s.expect(Locator.text("DeepVault")).toExist()
					s.expect(HtmlLocator.role("radiogroup", { name: "Lab state" })).toBeAbsent()
					s.expect(Locator.text("Proxmox lab")).toBeAbsent()
				}),
			),
		).resolves.toBeUndefined())

	it("a node card shows busy cores and used / total memory beside the percents, ARC left out", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({}))
					s.loaded("snapshot", snapshot())
					s.expect(
						Locator.inside(
							HtmlLocator.role("button", { name: /akasha/ }),
							Locator.text("2 / 8 cores"),
						),
					).toExist()
					s.expect(
						Locator.inside(
							HtmlLocator.role("button", { name: /akasha/ }),
							Locator.text("26.1 GB / 44.7 GB"),
						),
					).toExist()
					s.expect(
						Locator.inside(
							HtmlLocator.role("button", { name: /akasha/ }),
							Locator.text("18.6 GB / 279 GB"),
						),
					).toExist()
					s.expect(
						Locator.inside(
							HtmlLocator.role("button", { name: /akasha/ }),
							Locator.text("954 MB / 7.5 GB"),
						),
					).toExist()
				}),
			),
		).resolves.toBeUndefined())

	it("a node without capacity metrics shows the percents alone; one whose used memory is all ARC shows a real zero", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({
							nodes: [
								{
									...nodeRow("akasha"),
									cpus: 0,
									memUsed: 0,
									arc: 0,
									memTotal: 0,
									rootUsed: 0,
									rootTotal: 0,
									swapUsed: 0,
									swapTotal: 0,
								},
								{ ...nodeRow("thinkcentre-01"), memUsed: 2e9, arc: 2e9 },
							],
						}),
					)
					s.expect(
						Locator.inside(HtmlLocator.role("button", { name: /akasha/ }), Locator.text("25%")),
					).toExist()
					s.expect(
						Locator.inside(
							HtmlLocator.role("button", { name: /akasha/ }),
							Locator.attr("title", "0 cores"),
						),
					).toBeAbsent()
					s.expect(
						Locator.inside(
							HtmlLocator.role("button", { name: /akasha/ }),
							Locator.attr("title", "0 B"),
						),
					).toBeAbsent()
					s.expect(
						Locator.inside(
							HtmlLocator.role("button", { name: /thinkcentre-01/ }),
							Locator.attr("title", "0 B / 44.7 GB"),
						),
					).toExist()
				}),
			),
		).resolves.toBeUndefined())

	test("PATCHES #14: local storages stay per host, shared ones count once", async () => {
		const perNode = [
			{ name: "DeepVault", node: "akasha", shared: 1, used: 8e11, total: 1e12 },
			{ name: "DeepVault", node: "thinkcentre-01", shared: 1, used: 8e11, total: 1e12 },
			{ name: "local", node: "akasha", shared: 0, used: 26e9, total: 316e9 },
			{ name: "local", node: "thinkcentre-01", shared: 0, used: 22e9, total: 73e9 },
			{ name: "local-lvm", node: "thinkcentre-01", shared: 0, used: 132e9, total: 169e9 },
		]
		const data = snapshot({
			storage: perNode,
			storageMeta: [
				{ name: "DeepVault", type: "nfs", shared: 1, snapshotMs: NOW },
				{ name: "local", type: "dir", shared: 0, snapshotMs: NOW },
				{ name: "local-lvm", type: "lvmthin", shared: 0, snapshotMs: NOW },
			],
		})
		expect(Arr.map(data.storage, (s) => [s.name, Arr.join(s.nodes, "+")])).toEqual([
			["DeepVault", "akasha+thinkcentre-01"],
			["local-lvm", "thinkcentre-01"],
			["local", "thinkcentre-01"],
			["local", "akasha"],
		])
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({ tab: "storage" }))
					s.loaded("snapshot", data)
					s.expect(Locator.text("Cluster storage")).toExist()
					s.expect(Locator.text("1 shared · counted once")).toExist()
					s.expect(Locator.text("2 local")).toExist()
					s.expect(Locator.text("1 local")).toExist()
					s.expect(Locator.text("shared · 2 nodes")).toExist()
				}),
			),
		).resolves.toBeUndefined()
	})

	test("a node silent past the cut is offline and its guests unknown", async () => {
		const data = snapshot({ nodes: [nodeRow("akasha", NOW - 7 * 60_000), nodeRow("thinkcentre-01")] })
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({}))
					s.loaded("snapshot", data)
					s.expect(Locator.text("OFFLINE · 7m ago")).toExist()
				}),
			),
		).resolves.toBeUndefined()
		expect(
			Arr.map(
				Arr.filter(
					shownGuests(
						{ tab: "overview", query: "", guestScope: undefined, nodeFilter: undefined },
						data,
					),
					(row) => row.state === "unknown",
				),
				(row) => row.guest.vmid,
			),
		).toEqual(["101", "130"])
	})

	test("a node silent for hours keeps its card, and its guests are not read as deleted", async () => {
		const seenMs = NOW - 3 * 3_600_000
		const store = (name: string, node: string, shared: number, used: number) => ({
			name,
			node,
			shared,
			used,
			total: 100e9,
		})
		const data = snapshot(
			withLastReports(
				{
					nodes: [nodeRow("thinkcentre-01")],
					// adguard moved here after akasha went silent.
					guests: [
						guestRow("105", "nocodb", "thinkcentre-01", 0),
						guestRow("101", "adguard", "thinkcentre-01", 10),
					],
					storage: [store("DeepVault", "thinkcentre-01", 1, 50e9)],
				},
				[
					{
						name: "akasha",
						nodes: [nodeRow("akasha", seenMs), nodeRow("thinkcentre-01", seenMs)],
						guests: [
							guestRow("101", "adguard", "akasha", 1000),
							guestRow("130", "maple", "akasha", 2000),
							guestRow("106", "deleted-since", "thinkcentre-01", 5),
							guestRow("107", "moved-then-deleted", "akasha", 5),
						],
						storage: [store("DeepVault", "akasha", 1, 90e9), store("local", "akasha", 0, 20e9)],
					},
				],
				[
					{ vmid: "101", node: "thinkcentre-01" },
					{ vmid: "107", node: "thinkcentre-01" },
					{ vmid: "130", node: "akasha" },
				],
			),
		)
		expect(Arr.map(data.nodes, (node) => [node.name, node.lastSeenMs])).toEqual([
			["akasha", seenMs],
			["thinkcentre-01", NOW - 5_000],
		])
		expect(Arr.map(data.guests, (guest) => [guest.vmid, guest.node])).toEqual([
			["105", "thinkcentre-01"],
			["101", "thinkcentre-01"],
			["130", "akasha"],
		])
		expect(Arr.map(data.storage, (s) => [s.name, Arr.join(s.nodes, "+"), s.used])).toEqual([
			["DeepVault", "thinkcentre-01", 50e9],
			["local", "akasha", 20e9],
		])
		await expect(
			run(
				Effect.gen(function* () {
					const overview = yield* HtmlScene.make(ProxmoxPageNoDeps, props({}))
					overview.loaded("snapshot", data)
					overview.expect(Locator.text("OFFLINE · 3h ago")).toExist()
					// 130 has an archive: only 999, which no node ever reported, is deleted.
					const backups = yield* HtmlScene.make(ProxmoxPageNoDeps, props({ tab: "backups" }))
					backups.loaded("snapshot", data)
					backups.expect(Locator.text("Deleted guests (999)")).toExist()
				}),
			),
		).resolves.toBeUndefined()
	})

	test("a shared store reads as stale only once every node that reports it is silent", () =>
		expect(
			run(
				Effect.gen(function* () {
					const staleStore = Locator.inside(
						Locator.attr("data-proxmox-section", "storage"),
						Locator.attr("title", "Last values before reporting stopped"),
					)
					const seenMs = NOW - 3 * 3_600_000
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({ tab: "storage" }))
					s.loaded(
						"snapshot",
						snapshot({ nodes: [nodeRow("akasha", seenMs), nodeRow("thinkcentre-01")] }),
					)
					s.expect(staleStore).toBeAbsent()
					const all = yield* HtmlScene.make(ProxmoxPageNoDeps, props({ tab: "storage" }))
					all.loaded(
						"snapshot",
						snapshot({ nodes: [nodeRow("akasha", seenMs), nodeRow("thinkcentre-01", seenMs)] }),
					)
					all.expect(staleStore).toExist()
					all.expect(Locator.text("no storage reporting")).toExist()
				}),
			),
		).resolves.toBeUndefined())

	test("no node in the window shows the setup state, not an empty table", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({}))
					s.loaded("snapshot", snapshot({ nodes: [], guests: [], storage: [] }))
					s.expect(Locator.text("No Proxmox metrics in the last 24 hours")).toExist()
				}),
			),
		).resolves.toBeUndefined())

	it("backups tab: per-guest rows, deleted guests, unknown sizes and the collector's age", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({ tab: "backups" }))
					s.loaded("snapshot", snapshot())
					s.expect(Locator.text("Deleted guests (999)")).toExist()
					s.expect(
						Locator.text(
							"≥ marks a sum that leaves out unknown sizes (—): 1 archive is older than PVE's task history.",
						),
					).toExist()
					expect(Locator.textOf(s.get(Locator.attr("data-proxmox-section", "backups")))).toMatch(/backup data as of 1m ago/)
				}),
			),
		).resolves.toBeUndefined())

	it("sums with an unknown size are floors; an all-unknown sum and latest size read as a dash, never 0 B", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({ tab: "backups" }))
					s.loaded("snapshot", snapshot())
					s.expect(Locator.text("102 archives")).toBeAbsent()
					s.expect(Locator.text("2 archives · ≥ 1.7 GB")).toExist()
					s.expect(Locator.text("0 B")).toBeAbsent()
				}),
			),
		).resolves.toBeUndefined())

	it("guest network rates carry their unit", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({}))
					s.loaded("snapshot", snapshot())
					s.expect(Locator.text("1.2 KB/s / 900 B/s")).toExist()
				}),
			),
		).resolves.toBeUndefined())

	it("tab and node go to the URL; pressing the scoped node again clears it", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props({ node: "akasha" }))
					s.loaded("snapshot", snapshot())
					s.click(HtmlLocator.role("button", { name: "Storage" })).expectExact(Navigate)
					expect(s.pending[0]?.command.args).toEqual({
						url: "/infra/proxmox?tab=storage&node=akasha",
						isReplace: false,
					})
					s.resolve(Navigate, Component.noop)
					s.click(HtmlLocator.role("button", { name: /akasha/ })).expectExact(Navigate)
					expect(s.pending[0]?.command.args).toEqual({ url: "/infra/proxmox", isReplace: false })
					s.resolve(Navigate, Component.noop)
				}),
			),
		).resolves.toBeUndefined())

	it("the backups tab is a link away from any tab", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ProxmoxPageNoDeps, props())
					s.loaded("snapshot", snapshot())
					s.click(HtmlLocator.role("button", { name: "Backups" })).expectExact(Navigate)
					s.resolve(Navigate, Component.noop)
				}),
			),
		).resolves.toBeUndefined())
})
