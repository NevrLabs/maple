// Effect UI is a public preview: every API is experimental by design here.
// @effect-diagnostics experimentalApiUsage:off
/**
 * NevrLabs selfhost: the push platforms' pages (`/infra/proxmox`, `/infra/atlas`, `/infra/postgres`). Each
 * reads one snapshot of raw SQL over the last hour (Proxmox also finds nodes silent for up to a day), keyed on a tick so the 30 s poll and Try again re-read.
 */
import { Command, Query } from "effect/ui"
import { LoadFailure } from "@maple/views/data/load-failure"
import { Clock, Effect, Schema } from "effect"
import { loadAtlasSnapshot } from "../pages/infra-integrations/model/atlas/data"
import { AtlasSnapshot } from "../pages/infra-integrations/model/atlas/model"
import { loadPostgresSnapshot } from "../pages/infra-integrations/model/postgres/data"
import { PostgresSnapshot } from "../pages/infra-integrations/model/postgres/model"
import { loadProxmoxSnapshot } from "../pages/infra-integrations/model/proxmox/data"
import { ProxmoxSnapshot } from "../pages/infra-integrations/model/proxmox/model"

/** Every push-platform snapshot; the poll and Try again invalidate it. */
export const PushPlatformsTag = Query.Tag("push-platforms")

export class RefreshPushPlatforms extends Command.Service<RefreshPushPlatforms>()("push-platforms/Refresh", {
	invalidates: () => [PushPlatformsTag],
}) {
	static readonly layer = this.toLayer(() => Effect.void)
}

const Args = { orgId: Schema.String }

export class ReadProxmoxSnapshot extends Query.Service<ReadProxmoxSnapshot>()("maple/ReadProxmoxSnapshot", {
	args: Args,
	success: ProxmoxSnapshot,
	error: LoadFailure,
	staleTime: "20 seconds",
	tags: [PushPlatformsTag],
}) {
	static readonly layer = this.toLayer(() => Effect.flatMap(Clock.currentTimeMillis, loadProxmoxSnapshot))
}

export class ReadAtlasSnapshot extends Query.Service<ReadAtlasSnapshot>()("maple/ReadAtlasSnapshot", {
	args: Args,
	success: AtlasSnapshot,
	error: LoadFailure,
	staleTime: "20 seconds",
	tags: [PushPlatformsTag],
}) {
	static readonly layer = this.toLayer(() => Effect.flatMap(Clock.currentTimeMillis, loadAtlasSnapshot))
}

export class ReadPostgresSnapshot extends Query.Service<ReadPostgresSnapshot>()(
	"maple/ReadPostgresSnapshot",
	{
		args: Args,
		success: PostgresSnapshot,
		error: LoadFailure,
		staleTime: "20 seconds",
		tags: [PushPlatformsTag],
	},
) {
	static readonly layer = this.toLayer(() => Effect.flatMap(Clock.currentTimeMillis, loadPostgresSnapshot))
}
