/**
 * The shared detail pieces' states (header, Connect button, card shell, status card, disconnect
 * dialog): the Foldkit baselines and the Effect UI parity test draw each from the same case.
 */
import * as Policy from "@maple/domain/policy"
import { toLoadFailure } from "@maple/views/data/load-failure"
import { Schema } from "effect"
import { RailwayIntegrationStatus } from "@maple/domain/http"
import { ABSENT, INTEGRATIONS_NOW } from "../fixture-data"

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