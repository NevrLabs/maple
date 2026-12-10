/**
 * The frame states Local's root draws, as plain facts: where the app is, the viewport, the
 * sidebar and what the server probe last said. The frame's parity test renders each one.
 */
import { Option } from "effect"
import type { LocalEnv } from "../env"
import type { ServerState } from "../server/state"

/** The fixtures' clock: 2026-10-01 12:00:30 UTC. */
export const FRAME_NOW_MS = 1790856030000

export const FRAME_ENV: LocalEnv = {
	apiBase: "",
	port: "4318",
	otlpEndpoint: "http://127.0.0.1:4318",
	isHosted: false,
}

export type FrameState = Readonly<{
	name: string
	/** The fragment without its `#`. */
	hash: string
	env: LocalEnv
	isMobile: boolean
	isSidebarOpen: boolean
	isSidebarOpenMobile: boolean
	server: Option.Option<ServerState>
	hasIngested: boolean
	/** Results were on screen, so a gone server keeps the views under the notice. */
	hasCache: boolean
}>

const server = (overrides: Partial<ServerState> = {}): Option.Option<ServerState> =>
	Option.some({
		reachability: "connected",
		misses: 0,
		lastIngestAtMs: FRAME_NOW_MS - 20_000,
		legacy: false,
		rejection: null,
		checkedAtMs: FRAME_NOW_MS,
		hasConnected: true,
		...overrides,
	})

const base: FrameState = {
	name: "",
	hash: "/traces?range=6h&service=checkout",
	env: FRAME_ENV,
	isMobile: false,
	isSidebarOpen: true,
	isSidebarOpenMobile: false,
	server: server(),
	hasIngested: true,
	hasCache: false,
}
