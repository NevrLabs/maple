// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
import { defineNativePage, type NativePageSpec } from "../../../island"
import { AtlasPage, AtlasProps } from "./AtlasPage"

/** The island spec (NevrLabs selfhost, PATCHES #18). */
export const atlasPageSpec: NativePageSpec<"InfraAtlas", typeof AtlasProps.Type> = {
	routes: ["InfraAtlas"],
	propsSchema: AtlasProps,
	props: (route, envelope) => ({ search: route.search, ...envelope }),
	breadcrumbs: [{ label: "Infrastructure", href: "/infra" }, { label: "MongoDB Atlas" }],
	hasSource: true,
}

/** `/infra/atlas`: Atlas projects, clusters and their members from Atlas's Prometheus integration. */
export const page = defineNativePage("InfraAtlas", AtlasPage, atlasPageSpec)
