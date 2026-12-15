import { DateTime, Effect } from "effect"
import { adoptOidcSessionFromUrl } from "./auth-api"
import { browserStorage, captureOAuthReturn } from "./oauth-return-stash"

// NevrLabs selfhost (PATCHES #4): the OIDC callback's `/#maple_session=` moves into the tab's session
// store and leaves the URL before the root reads the stored session.
Effect.runSync(adoptOidcSessionFromUrl)

// Imported first by `entry.ts`, so an OAuth return's fragment (it carries an authorization code)
// leaves the URL before routing, telemetry's page view or session replay can read it.
Effect.runSync(
	captureOAuthReturn({
		hash: window.location.hash,
		now: DateTime.nowUnsafe().epochMilliseconds,
		storage: browserStorage,
		stripHash: () =>
			window.history.replaceState(
				window.history.state,
				"",
				`${window.location.pathname}${window.location.search}`,
			),
	}),
)
