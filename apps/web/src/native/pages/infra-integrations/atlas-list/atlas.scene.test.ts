// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
// NevrLabs selfhost: /infra/atlas clusters, health and the drawn page (PATCHES #18).
import { HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { Array as Arr, Effect, Option, type Scope } from "effect"
import { describe, expect, it, test } from "vitest"
import { DESKTOP_MEDIA, fixtureNativeContext } from "../../../context"
import { rawSqlIssue } from "@maple/domain/raw-sql"
import {
	assembleSnapshot,
	NODES_SQL,
	PRESENCE_SQL,
	RATES_SQL,
	SPARK_SQL,
} from "../../../model/infra-integrations/atlas/data"
import type { AtlasSnapshot } from "../../../model/infra-integrations/atlas/model"
import { AtlasPageNoDeps, clusterSubline, clustersOf, isDown, orderedNodes, shortName } from "./AtlasPage"

const run = <E>(steps: Effect.Effect<void, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(steps))
const props = (search: Record<string, never> = {}) => ({
	search,
	context: fixtureNativeContext({ orgId: "org_acme", timeZone: "UTC" }),
	media: DESKTOP_MEDIA,
})

const NOW = 1_794_560_000_000

const host = (n: number) => `cluster0-shard-00-0${n}-pri.abcde1.mongodb.net:27018`
const qaHost = (n: number) => `cluster-qa-shard-00-0${n}-pri.fghij2.mongodb.net:27018`
const shardOneHost = "cluster0-shard-01-00-pri.abcde1.mongodb.net:27018"

/** The labels Atlas's Prometheus integration sends, shaped like a real cluster's (read off the warehouse,
 * 2026-11-26). The organization and project ids and the project name are made up: this repository is public. */
const LIVE = {
	orgId: "5f8a2c41d9e7b3601c4a7b2d",
	projectId: "7d31e9b4c0a5f286d1e3b9a7",
	project: "production",
	cluster: "cluster0",
	provider: "AWS",
	region: "ap-southeast-1",
} as const

/** Raw-SQL rows as the API returns them: `rs_state` is a string attribute, counters already rates. */
const nodeRow = (n: number, state: string, lastSeenMs = NOW - 10_000) => ({
	host: host(n),
	...LIVE,
	replicaSet: "atlas-6fng94-shard-0",
	zone: `apse1-az${n + 1}`,
	state,
	up: 1,
	connections: 150 + n,
	connectionsFree: 2849 - n,
	queue: 0,
	residentMiB: 2733,
	cacheBytes: 2147483648,
	oplogBytes: 3394596864,
	oplogMaxBytes: 6335496192,
	lastSeenMs,
})

/** A second project's cluster under the same organization. */
const qaRow = (n: number, state: string, lastSeenMs = NOW - 10_000) => ({
	...nodeRow(n, state, lastSeenMs),
	host: qaHost(n),
	projectId: "5b1d0c73a2f4e67890123456",
	project: "qa",
	cluster: "cluster-qa",
	replicaSet: "atlas-fghij2-shard-0",
})

const snapshot = (overrides: Partial<Parameters<typeof assembleSnapshot>[0]> = {}): AtlasSnapshot =>
	assembleSnapshot({
		nowMs: NOW,
		nodes: [nodeRow(0, "2"), nodeRow(1, "1"), nodeRow(2, "2")],
		rates: [
			{
				host: host(1),
				op_query: 7.6,
				op_insert: 1.5,
				op_update: 2.2,
				op_delete: 0.9,
				op_getmore: 24,
				op_command: 53.4,
				asserts: 0.99,
			},
		],
		sparks: [{ host: host(1), spark: [178, 185, 171, 191, 170] }],
		...overrides,
	})

const liveRow = Locator.inside(
	Locator.attr("data-atlas-section", "clusters"),
	Locator.attr("data-atlas-cluster", "cluster0"),
)

describe("atlas route", () => {
	it("every query passes the raw-SQL validator the warehouse applies", () => {
		for (const sql of [NODES_SQL, RATES_SQL, SPARK_SQL, PRESENCE_SQL]) expect(rawSqlIssue(sql)).toBeNull()
	})

	test("raw-SQL rows join per member; a member without rates reads zero, not missing", () => {
		const data = snapshot()
		const member = (hostOf: string) =>
			Option.getOrUndefined(Arr.findFirst(data.nodes, (node) => node.host === hostOf))
		expect(member(host(1))).toMatchObject({
			orgId: "5f8a2c41d9e7b3601c4a7b2d",
			projectId: "7d31e9b4c0a5f286d1e3b9a7",
			project: "production",
			cluster: "cluster0",
			provider: "AWS",
			region: "ap-southeast-1",
			state: 1,
			ops: { command: 53.4, getmore: 24 },
			asserts: 0.99,
			connectionsSpark: [178, 185, 171, 191, 170],
		})
		expect(member(host(0))).toMatchObject({ state: 2, ops: { command: 0 }, connectionsSpark: [] })
	})

	test("a label a scrape did not send reads empty, never null or undefined", () => {
		const { nodes } = assembleSnapshot({
			nowMs: NOW,
			nodes: [{ ...nodeRow(2, "2"), project: null, region: undefined, replicaSet: null }],
			rates: [],
			sparks: [],
		})
		expect(nodes[0]).toMatchObject({ project: "", region: "", replicaSet: "" })
	})

	test("primary first; names drop the private-endpoint -pri, not the role", () => {
		expect(Arr.map(orderedNodes(snapshot()), shortName)).toEqual([
			"shard-00-01",
			"shard-00-00",
			"shard-00-02",
		])
	})

	test("members group into clusters by project, then cluster; a nameless cluster reads as its replica set", () => {
		const data = snapshot({
			nodes: [
				nodeRow(0, "2"),
				nodeRow(1, "1"),
				nodeRow(2, "2"),
				{ ...nodeRow(0, "2"), host: shardOneHost, replicaSet: "atlas-6fng94-shard-1" },
				qaRow(0, "1"),
				qaRow(1, "2"),
				{
					...nodeRow(1, "2"),
					host: "analyst-01-pri.abcde1.mongodb.net:27018",
					cluster: "",
					replicaSet: "",
				},
			],
		})
		const clusters = clustersOf(data)
		expect(Arr.map(clusters, (cluster) => [cluster.project, cluster.name])).toEqual([
			["production", "analyst-01-pri.abcde1.mongodb.net:27018"],
			["production", "cluster0"],
			["qa", "cluster-qa"],
		])
		expect(
			Arr.map(clusters, (cluster) => [cluster.replicaSets, Arr.map(cluster.nodes, shortName)]),
		).toEqual([
			[[], ["analyst-01"]],
			[
				["atlas-6fng94-shard-0", "atlas-6fng94-shard-1"],
				["shard-00-01", "shard-00-00", "shard-00-02", "shard-01-00"],
			],
			[["atlas-fghij2-shard-0"], ["shard-00-00", "shard-00-01"]],
		])
		// The subline counts replica sets only: Atlas numbers every set `shard-N`, sharded or not.
		expect(Arr.map(clusters, clusterSubline)).toEqual([
			"",
			"2 replica sets: atlas-6fng94-shard-0, atlas-6fng94-shard-1",
			"atlas-fghij2-shard-0",
		])
	})

	test("live: the cluster table names the project, replica set and region; members sit under their cluster with their role", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded("snapshot", snapshot())
					s.expect(
						Locator.text("production · cluster0 · 3 members · Prometheus integration, every 30 s"),
					).toExist()
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "ok")
					s.expect(Locator.text("atlas-6fng94-shard-0")).toExist()
					s.expect(Locator.text("7d31e9b4c0a5f286d1e3b9a7")).toExist()
					s.expect(Locator.text("AWS ap-southeast-1")).toExist()
					s.expect(Locator.text("Primaries")).toExist()
					s.expect(Locator.text("1 primary")).toExist()
					s.expect(
						Locator.inside(
							Locator.attr("data-atlas-section", "members"),
							Locator.text("production"),
						),
					).toExist()
					s.expect(
						Locator.inside(
							Locator.attr("data-atlas-section", "members"),
							Locator.text("shard-00-01"),
						),
					).toExist()
					s.expect(
						Locator.inside(
							Locator.attr("data-atlas-section", "members"),
							Locator.text("shard-00-00"),
						),
					).toExist()
					s.expect(
						Locator.inside(
							Locator.attr("data-atlas-node", "shard-00-01"),
							Locator.text("Primary"),
						),
					).toExist()
					s.expect(
						Locator.inside(
							Locator.attr("data-atlas-node", "shard-00-00"),
							Locator.text("Secondary"),
						),
					).toExist()
				}),
			),
		).resolves.toBeUndefined())

	it("several projects: the description counts them and each cluster's section names its own project", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({ nodes: [nodeRow(1, "1"), nodeRow(2, "2"), qaRow(0, "1")] }),
					)
					s.expect(
						Locator.text("2 projects · 2 clusters · 3 members · Prometheus integration, every 30 s"),
					).toExist()
					s.expect(Locator.text("5b1d0c73a2f4e67890123456")).toExist()
					s.expect(Locator.text("2 clusters, every replica set with a primary")).toExist()
					s.expect(
						Locator.inside(
							Locator.and(
								Locator.attr("data-atlas-section", "members"),
								Locator.attr("data-atlas-cluster", "cluster-qa"),
							),
							Locator.text("qa"),
						),
					).toExist()
					s.expect(
						Locator.inside(
							Locator.and(
								Locator.attr("data-atlas-section", "members"),
								Locator.attr("data-atlas-cluster", "cluster0"),
							),
							Locator.text("production"),
						),
					).toExist()
				}),
			),
		).resolves.toBeUndefined())

	test("a member silent for two minutes is down: the rail names it, the row says for how long", async () => {
		const data = snapshot({
			nodes: [nodeRow(0, "2", NOW - 5 * 60_000), nodeRow(1, "1"), nodeRow(2, "2")],
		})
		expect(Arr.map(data.nodes, (node) => isDown(node, NOW))).toEqual([true, false, false])
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded("snapshot", data)
					s.expect(Locator.text("shard-00-00 down")).toExist()
					s.expect(Locator.text("silent 5m")).toExist()
				}),
			),
		).resolves.toBeUndefined()
	})

	test("with several clusters the tile counts the down members and names their cluster; that cluster's row turns critical", async () => {
		const data = snapshot({
			nodes: [nodeRow(1, "1"), qaRow(0, "1", NOW - 5 * 60_000), qaRow(1, "2")],
		})
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded("snapshot", data)
					s.expect(Locator.text("1 down in cluster-qa")).toExist()
					s.expect(Locator.text("2/3")).toExist()
					s.expect(Locator.text("1/2")).toExist()
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "ok")
					s.expect(
						Locator.inside(Locator.attr("data-atlas-section", "clusters"), Locator.attr("data-atlas-cluster", "cluster-qa")),
					).toHaveAttribute("data-atlas-cluster-state", "crit")
				}),
			),
		).resolves.toBeUndefined()
	})

	test("every member up and none primary: the row is critical and reads degraded, not members down", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({ nodes: [nodeRow(0, "2"), nodeRow(1, "2"), nodeRow(2, "2")] }),
					)
					s.expect(Locator.text("3/3")).toExist()
					s.expect(Locator.text("no primary")).toExist()
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "crit")
					s.expect(
						Locator.inside(
							Locator.attr("data-atlas-section", "clusters"),
							Locator.attr("aria-label", "degraded"),
						),
					).toExist()
				}),
			),
		).resolves.toBeUndefined())

	it("two members reporting primary in one replica set is not healthy; the tile reports the count, not a fault", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({ nodes: [nodeRow(0, "1"), nodeRow(1, "1"), nodeRow(2, "2")] }),
					)
					s.expect(Locator.text("2 report primary")).toExist()
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "crit")
				}),
			),
		).resolves.toBeUndefined())

	it("a cluster with one primary in each of two replica sets is healthy", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({
							nodes: [
								nodeRow(0, "2"),
								nodeRow(1, "1"),
								{
									...nodeRow(0, "1"),
									host: shardOneHost,
									replicaSet: "atlas-6fng94-shard-1",
								},
							],
						}),
					)
					s.expect(Locator.text("2 primaries")).toExist()
					s.expect(
						Locator.text("2 replica sets: atlas-6fng94-shard-0, atlas-6fng94-shard-1"),
					).toExist()
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "ok")
				}),
			),
		).resolves.toBeUndefined())

	it("two replica sets and both primaries in the first: critical, and the tile names the set without one", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({
							nodes: [
								nodeRow(0, "1"),
								nodeRow(1, "1"),
								{
									...nodeRow(0, "2"),
									host: shardOneHost,
									replicaSet: "atlas-6fng94-shard-1",
								},
							],
						}),
					)
					s.expect(Locator.text("1 replica set without a primary")).toExist()
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "crit")
				}),
			),
		).resolves.toBeUndefined())

	it("a live member that is neither primary nor secondary makes the cluster degraded, not healthy, not members down", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({ nodes: [nodeRow(0, "3"), nodeRow(1, "1"), nodeRow(2, "2")] }),
					)
					s.expect(Locator.text("3/3")).toExist()
					s.expect(Locator.text("a member not primary or secondary")).toHaveAttribute(
						"title",
						"a member not primary or secondary",
					)
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "crit")
					s.expect(
						Locator.inside(
							Locator.attr("data-atlas-section", "clusters"),
							Locator.attr("aria-label", "degraded"),
						),
					).toExist()
					s.expect(
						Locator.inside(
							Locator.attr("data-atlas-node", "shard-00-00"),
							Locator.text("Other state"),
						),
					).toExist()
				}),
			),
		).resolves.toBeUndefined())

	test("with several clusters the tile counts the ones without a primary, or otherwise not healthy", async () => {
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({ nodes: [nodeRow(0, "2"), nodeRow(1, "2"), qaRow(0, "1")] }),
					)
					s.expect(Locator.text("1 cluster with a replica set missing its primary")).toExist()
				}),
			),
		).resolves.toBeUndefined()
		// A cluster with several replica sets is counted once, and the sentence says which part of it fails.
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({
							nodes: [
								nodeRow(1, "1"),
								nodeRow(2, "2"),
								{
									...nodeRow(0, "1"),
									host: shardOneHost,
									replicaSet: "atlas-6fng94-shard-1",
								},
								qaRow(0, "1"),
							],
						}),
					)
					s.expect(Locator.text("2 clusters, every replica set with a primary")).toExist()
				}),
			),
		).resolves.toBeUndefined()
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({
							nodes: [
								nodeRow(1, "1"),
								nodeRow(2, "2"),
								{
									...nodeRow(0, "2"),
									host: shardOneHost,
									replicaSet: "atlas-6fng94-shard-1",
								},
								qaRow(0, "1"),
							],
						}),
					)
					s.expect(Locator.text("1 cluster with a replica set missing its primary")).toExist()
				}),
			),
		).resolves.toBeUndefined()
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({ nodes: [nodeRow(0, "3"), nodeRow(1, "1"), qaRow(0, "1")] }),
					)
					s.expect(Locator.text("1 cluster not healthy")).toExist()
				}),
			),
		).resolves.toBeUndefined()
	})

	test("members that report no replica set name: one primary is healthy, two are not", async () => {
		const unnamed = (states: ReadonlyArray<string>) =>
			Arr.map(states, (state, index) => ({ ...nodeRow(index, state), replicaSet: "" }))
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded("snapshot", snapshot({ nodes: unnamed(["2", "1", "2"]) }))
					s.expect(Locator.text("1 primary")).toExist()
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "ok")
				}),
			),
		).resolves.toBeUndefined()
		await expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded("snapshot", snapshot({ nodes: unnamed(["2", "1", "1"]) }))
					s.expect(Locator.text("2 report primary")).toExist()
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "crit")
				}),
			),
		).resolves.toBeUndefined()
	})

	test("three replica sets, a primary in only one: the tile counts the sets without one", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded(
						"snapshot",
						snapshot({
							nodes: [
								nodeRow(1, "1"),
								nodeRow(0, "2"),
								{
									...nodeRow(0, "2"),
									host: shardOneHost,
									replicaSet: "atlas-6fng94-shard-1",
								},
								{
									...nodeRow(0, "2"),
									host: "cluster0-shard-02-00-pri.abcde1.mongodb.net:27018",
									replicaSet: "atlas-6fng94-shard-2",
								},
							],
						}),
					)
					s.expect(Locator.text("2 replica sets without a primary")).toExist()
					s.expect(liveRow).toHaveAttribute("data-atlas-cluster-state", "crit")
				}),
			),
		).resolves.toBeUndefined())

	it("no member in the window shows the setup state", () =>
		expect(
			run(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(AtlasPageNoDeps, props({}))
					s.loaded("snapshot", snapshot({ nodes: [] }))
					s.expect(Locator.text("No MongoDB Atlas metrics in the last hour")).toExist()
				}),
			),
		).resolves.toBeUndefined())
})
