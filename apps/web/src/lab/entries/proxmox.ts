// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
import { Component } from "effect/ui"
import { Effect, Layer } from "effect"
import { defineNativePage } from "../../native/island"
import { appRequestsLayer } from "../../native/app-requests"
import type { ProxmoxSnapshot } from "../../native/model/infra-integrations/proxmox/model"
import { proxmoxPageSpec } from "../../native/pages/infra-integrations/proxmox-list"
import { ProxmoxPageNoDeps } from "../../native/pages/infra-integrations/proxmox-list/ProxmoxPage"
import { ReadProxmoxSnapshot, RefreshPushPlatforms } from "../../native/queries/push-platforms"
import { AppRoute } from "../../route"
import { nativeShellLab } from "../native-shell-lab"
import { PROXMOX_FIXTURE } from "../proxmox-fixture.generated"

// `/lab/proxmox?item=<state>` (NevrLabs selfhost): the `/infra/proxmox` page inside the real shell over a real
// FxCluster snapshot. `offline` ages one node's last push past the silence cut; tabs are `?tab=` on the page.

const ITEMS = ["live", "storage", "backups", "offline", "loading", "empty"] as const
type ProxmoxLabState = (typeof ITEMS)[number]

const BASE: ProxmoxSnapshot = {
	...(PROXMOX_FIXTURE as unknown as ProxmoxSnapshot),
	backupsAsOfMs: PROXMOX_FIXTURE.capturedAtMs,
}

const snapshotOf = (state: ProxmoxLabState): ProxmoxSnapshot =>
	state === "offline"
		? {
				...BASE,
				nodes: BASE.nodes.map((node) =>
					node.name === "thinkcentre-02" ? { ...node, lastSeenMs: BASE.capturedAtMs - 7 * 60_000 } : node,
				),
			}
		: state === "empty"
			? { ...BASE, nodes: [], guests: [], storage: [] }
			: BASE

export const lab = nativeShellLab("Proxmox", {
	path: "/lab/proxmox",
	items: ITEMS,
	route: (item) =>
		AppRoute.InfraProxmox({
			search: item === "storage" || item === "backups" ? { tab: item } : {},
		}),
	orgId: "org_acme",
	stateBar: false,
	page: (item) =>
		defineNativePage(
			"InfraProxmox",
			ProxmoxPageNoDeps.pipe(
				Component.provide([
					Layer.mergeAll(
						ReadProxmoxSnapshot.toLayer(() =>
							item === "loading" ? Effect.never : Effect.succeed(snapshotOf(item)),
						),
						RefreshPushPlatforms.layer,
					),
					...appRequestsLayer,
				]),
			),
			{
				...proxmoxPageSpec,
				props: (_route, envelope) => ({
					search: item === "storage" || item === "backups" ? { tab: item } : {},
					...envelope,
				}),
			},
		),
})
