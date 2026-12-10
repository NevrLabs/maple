/**
 * The shared detail pieces' states (header, Connect button, card shell, status card, disconnect
 * dialog): the Foldkit baselines and the Effect UI parity test draw each from the same case.
 */
import * as Policy from "@maple/domain/policy"
import { toLoadFailure } from "@maple/views/data/load-failure"
import { Schema } from "effect"
import { RailwayIntegrationStatus } from "@maple/domain/http"
import type { ProviderId } from "../../../kit/providers"
import { ABSENT, INTEGRATIONS_NOW } from "../fixture-data"
import type { StatusAnswers } from "../hub-states"

export const FAILURE = toLoadFailure(new Error("The API is down"))
export const MEMBER = Policy.grantsOf(["org:member"])

/** Railway connected, synced five minutes before the fixture clock. */
export const RAILWAY_CONNECTED = Schema.decodeSync(RailwayIntegrationStatus)({
	...Schema.encodeSync(RailwayIntegrationStatus)(ABSENT.railway),
	connected: true,
	workspaceNames: "Acme",
	connectedAt: INTEGRATIONS_NOW - 86_400_000,
	lastSyncedAt: INTEGRATIONS_NOW - 300_000,
})

export type HeaderCase = Readonly<{
	integration: ProviderId
	statuses: StatusAnswers
	grants?: ReadonlyArray<Policy.Permission>
	/** The connect start is in flight. */
	isStarting?: boolean
	/** A plain "Sync now" button in the actions slot. */
	hasAction?: boolean
	/** A custom status line ("Custom line") in place of the overview's. */
	hasStatusLine?: boolean
}>
export type CardCase = Readonly<{
	/** The shared disconnect dialog's integration, or none. */
	integration: "linear" | null
	hasBadge: boolean
	titleClassName?: string
	titleWraps?: boolean
	hasSummary: boolean
	summaryLayout?: "spaced" | "tight" | "stacked"
	notice?: "alert" | "error"
	hasBody?: boolean
	actionsAtEnd?: boolean
	hasAfterActions?: boolean
	contentGap?: string | null
	hasTable?: boolean
	hasFooter?: boolean
	dialog?: "open" | "pending"
}>
export type StatusCardCase = Readonly<{
	answer: "loading" | "failed" | "ok" | "stale"
	stale?: "render" | "failure"
	customLoading?: boolean
}>