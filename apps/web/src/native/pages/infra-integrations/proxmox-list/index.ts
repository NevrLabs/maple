// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
import { defineNativePage, type NativePageSpec } from "../../../island"
import { ProxmoxPage, ProxmoxProps } from "./ProxmoxPage"

/** The island spec (NevrLabs selfhost, PATCHES #3). */
export const proxmoxPageSpec: NativePageSpec<"InfraProxmox", typeof ProxmoxProps.Type> = {
	routes: ["InfraProxmox"],
	propsSchema: ProxmoxProps,
	props: (route, envelope) => ({ search: route.search, ...envelope }),
	breadcrumbs: [{ label: "Infrastructure", href: "/infra" }, { label: "Proxmox" }],
	hasSource: true,
}

/** `/infra/proxmox`: Proxmox VE nodes, guests, storage and backups from PVE's metric server. */
export const page = defineNativePage("InfraProxmox", ProxmoxPage, proxmoxPageSpec)
