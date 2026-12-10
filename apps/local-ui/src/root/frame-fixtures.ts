/**
 * The frame's fixture clock and env, as plain facts: where Local runs and what it points at.
 * (The per-state table that used to live here went with the parity test that rendered it; the
 * root story test builds its own scenarios.)
 */
import type { LocalEnv } from "../env"

export const FRAME_ENV: LocalEnv = {
	apiBase: "",
	port: "4318",
	otlpEndpoint: "http://127.0.0.1:4318",
	isHosted: false,
}
