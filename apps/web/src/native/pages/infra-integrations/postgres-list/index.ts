// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
import { defineNativePage, type NativePageSpec } from "../../../island"
import { PostgresPage, PostgresProps } from "./PostgresPage"

/** The island spec (NevrLabs selfhost, PATCHES #26). */
export const postgresPageSpec: NativePageSpec<"InfraPostgres", typeof PostgresProps.Type> = {
	routes: ["InfraPostgres"],
	propsSchema: PostgresProps,
	props: (route, envelope) => ({ search: route.search, ...envelope }),
	breadcrumbs: [{ label: "Infrastructure", href: "/infra" }, { label: "PostgreSQL" }],
	hasSource: true,
}

/** `/infra/postgres`: PostgreSQL instances and Patroni roles from the postgresql receiver. */
export const page = defineNativePage("InfraPostgres", PostgresPage, postgresPageSpec)
