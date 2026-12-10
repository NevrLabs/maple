// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/** The query panel on a state's draft, for its parity and behaviour tests and the lab. */
import type { QueryPanelProps } from "./messages"
import type { PanelState } from "./states"

export const panelFixtureProps = (state: PanelState): QueryPanelProps => ({
	query: state.query,
	index: state.index ?? 0,
	canRemove: state.canRemove ?? true,
	intervalPlaceholder: state.intervalPlaceholder ?? "Auto",
	hasHeaderActions: state.hasHeaderActions ?? false,
	hasVisibilityToggle: state.hasVisibilityToggle ?? false,
	metricOptions: state.metricOptions ?? [],
	metricSearch: state.metricSearch ?? "",
	breakdownKeys: state.breakdownKeys ?? { attributes: [], resources: [] },
	values: state.values ?? {},
	window: null,
})
