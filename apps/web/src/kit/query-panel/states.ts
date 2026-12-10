/** The query panel's state, as the panel state both panel versions are drawn from. */
import type { QueryDraft } from "../query-builder/draft"
import type { MetricOption } from "../query-builder/metric-options"
import type { MetricKeys } from "../query-builder/metrics-body"
import type { WhereClauseAutocompleteValues } from "../query-builder/where-clause-autocomplete"

export type PanelState = Readonly<{
	query: QueryDraft
	index?: number | undefined
	canRemove?: boolean | undefined
	hasHeaderActions?: boolean | undefined
	hasVisibilityToggle?: boolean | undefined
	isCollapsed?: boolean | undefined
	/** The text editor was chosen. */
	isTextMode?: boolean | undefined
	/** "Add condition" was pressed: an empty row follows the parsed ones. */
	hasNewRow?: boolean | undefined
	intervalPlaceholder?: string | undefined
	metricOptions?: ReadonlyArray<MetricOption> | undefined
	metricSearch?: string | undefined
	breakdownKeys?: MetricKeys | undefined
	values?: WhereClauseAutocompleteValues | undefined
}>
