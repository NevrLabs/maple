# Upstream files modified by the NevrLabs selfhost fork

Keep this list minimal; every entry is a merge conflict risk.

## Upstream merge reconciliation — run 21 (2026-12-04): the dashboard moved to Effect UI

Merge onto upstream `d08e18cba4` (fork base `ab65c72088`). Upstream #3232 replaced the Foldkit dashboard
(`apps/web/src/page/**`, `apps/web/src/shell/**`) with Effect UI (`apps/web/src/native/**`). Every web path in the
entries below that names `apps/web/src/page/<x>` or `apps/web/src/shell/<x>` now lives at its native equivalent:

| Patch | Was (Foldkit) | Now (Effect UI) |
|---|---|---|
| #3/#18/#26 push-platform pages | `page/infra-integrations/{proxmox,atlas,postgres}/` | data/model: `native/model/infra-integrations/<x>/`; pages: `native/pages/infra-integrations/{proxmox,atlas,postgres}-list/` on one shell `push-kit/` (30 s poll, last snapshot kept on a failed refresh); reads `native/queries/push-platforms.ts`; registry `native/root/registry.ts` |
| #3/#18/#26 shell presence | `shell/data.ts` | `native/root/shell/effects.ts` (each loader `orElseSucceed(false)`) |
| #3/#18/#26 labs | `lab/proxmox-lab/`, `lab/entries/{atlas,postgres}.ts` (Foldkit) | `lab/entries/{proxmox,atlas,postgres}.ts` on `nativeShellLab`; fixture `lab/proxmox-fixture.generated.ts` |
| #4 OIDC sign-in | `page/sign-in/`, `main.ts` | `native/pages/sign-in/`, `platform/oauth-return-boot.ts`, `native/root/view.ts` |
| #5 viewer rule | `native/context.ts` + Foldkit pages | `native/context.ts` (`requiresSession` true for a viewer); settings `isClerk = requiresSession && !isViewerSession()`; Members tab `native/pages/settings/selfhost-members/`; alerts hub `headerActions`, dashboards list `Actions` hide create for a viewer |
| #11 status tiers | `page/status-pages/shared/derive.ts` | `native/model/status-pages/shared/derive.ts` |
| #14 services liveness | `page/services/list/` | `native/pages/services/{liveness,list-derive,ServicesListPage,ListView}.ts` (`dead` search param; nothing hidden while liveness is unknown) |
| #15 rate formatter cache | `packages/ui/src/lib/format.ts` | adopted upstream as `rateFormats`; the fork's `format-rate-cache.test.ts` still covers it. `lab/entries/bench/ui-lag.ts` dropped: upstream's `/lab/services` covers the same render |
| #23/#25 Atlas/Twilio cost | `page/cost/` | `native/pages/cost/{main/add-source,main/messages,main/view-sources,shared/credential-copy}.ts` |
| #26 Push rail | `page/sources/connect/` | `native/pages/sources/connect/PushRail.ts` |
| #28 absolute figures | `page/infra/**` | `native/pages/infra/**` + `native/kit/InfraRowParts.ts` (upstream PR #3239's port) |

Parity snapshots changed only where a fork patch draws: status-pages 99.86% (#11), the shell nav's three push-platform
rows, the cost add-source states (Atlas + Twilio), the `/sources/new` picker (29 sources). Upstream's own
`cost.parity.test.ts` fails 22 tests at `d08e18cba4` too; not ours. oxlint under upstream's tightened
`.oxlintrc.effect.json` reports 250 findings on the fork-ported files: debt, not gated by `gates.yml`.

## Upstream merge reconciliation (2026-11-11)

Merge `374d54caf`: fork input `fd23f5f06`, upstream `1e96be8a1b` (98 commits since `e231894bc`).
PATCHES #1–#17 remain intentional; nothing was superseded without verification.

Upstream moved the setup-audit engine: checks now live in `packages/backend/src/services/org/setup-audit.ts`
(`packages/domain/src/setup-audit.ts` is wire types only) and the audit query layer was rebuilt on the
`Datasources` abstraction. Ports:

- #16 native-scope applicability re-ported: `auditNativeSpanProfileByServiceQuery` (Datasources style),
  `WarehouseAuditInputs.nativeSpanShape`, the `nativeSpanProfiles`/`hasNativeSpans`/`nativeAuditPass`
  helpers, and native filtering on LOG-01, the LOG-02 traced set, the swallowed-errors check and
  STAT-04. The all-kind orphan join is re-ported onto the new builder: parents read `Datasources.traces`
  with deduped `(TraceId, SpanId)` identities, keeping upstream's `trace_list_mv` external-parent join
  and TRC-04; the SQL baseline is hand-combined and verified by the catalog test on the builder.
- #17 re-ported onto the grouped CFG-INTEG-02: capability-denied datasets stay listed (note
  "unavailable — Cloudflare dataset settings deny collection"), excluded from the failing set, with the
  unavailable count in the detail and a pass-with-detail when nothing else fails. The fork's
  unavailable-dataset test rides the new note format (`includes`).
- #1 re-ported across `WarehouseSqlClientFactory`: `selfhostWrite` + factory both feed `resolveRoute`;
  the ClickHouse client's `insert` accepts `JSONEachRow` only for `kind=clickhouse` configs.
- #2 moves with the `platform/` package: `sameOrigin` resolution now wraps upstream's `envUrl` in
  `apps/web/src/platform/{api-base-url,electric-sync-url}.ts`.
- #3 registration survives the `providerItem` nav refactor and the `Integration`/`INTEGRATION_IDS`
  unification (infra-surfaces carries `proxmox`); `InfraProxmoxSearch` keeps its route slot.
- #5 viewer gating added to the new alerts `headerActions` (inbox/rules branch) and the settings
  `TAB_TAGS` members ternary; selfhost-members imports the moved `platform/api-base-url`.
- #13 `tier` rides upstream's `openHeaders` record refactor in UptimeMonitorsService.
- #14 liveness wires into the `kit/service-health` + `kit/facets` extraction (`livenessStep` in
  `requestAll`, `CompletedFetchLiveness`/`ClickedShowDead`, model field, derive imports combined).

## Upstream merge reconciliation (2026-11-08)

Merge base `d2b1413e`; fork input `2c94e431`; upstream `e231894bc`.
PATCHES #1–#17 remain intentional. No behavioral patch is declared superseded without verification.
Upstream commit `5447a6c3` extracted the shared UI/charts into `@maple/views`:

- #3 Proxmox and #5 Members import the extracted primitives/data helpers.
- #3 Proxmox presence augments the combined infra-surfaces response; the old per-provider sidebar commands
  are superseded by upstream's combined probe (not the Proxmox behavior).
- #5 settings/Alerts use upstream permissions while the selfhost route gate remains authoritative for
  viewers. OIDC/root identity, revocation and Members management are retained.
- #6 provides upstream's new VCS backfill port through the existing durable Postgres consumer. The new
  cancellation-review port remains disabled like other cloud-only queues; share links get the upstream
  6000/minute aggregate limiter. `ports.test.ts` exercises the added runtime dependencies.
- #1 provides a fresh upstream WorkerExecutionContext at the Bun request boundary, preserving caller
  services for deferred waitUntil work. Without it query handlers fail500 despite healthy login/health.
  `request-context.test.ts` covers that boundary; candidate Services reads verify real warehouse data.
- The image bundler externalizes optional Astro configuration and React devtools imports, consistent
  with its existing build-tool exclusions; no runtime dependency was added.
- The revive Services fixture completes the fork liveness request before asserting a parked view;
  the lab registry retains the existing `/lab/bench/ui-lag` entry after upstream registry changes.
- Warehouse driver tests distinguish the managed read-only gateway from vanilla selfhost ClickHouse;
  direct driver construction bypasses env routing, so unsetting `CLICKHOUSE_WRITE_USER` cannot make
  that low-level vanilla driver reject inserts. Mocked wire framing covers the retained fork write path.
- #15 first-mount sizing is ported to `packages/views/src/charts/chart-mounts.ts`. Upstream still created
  every chart at 320px then measured; therefore the performance fix is NOT superseded by the move.
- #11 retains informational groups, failure-based uptime and row icons alongside upstream status changes.
  Both the editor badge and page-list summary exclude informational groups from the overall banner,
  matching the public preview; component rows remain visible. Members keeps a minimum-width table
  inside the existing scroll wrapper so identity names and roles do not overlap on phones.
- #13 retains its existing tier migration and schema; migration rehearsal must verify divergent snapshot
  lineages before any deployment.
- #16/#17 retain native-scope/all-kind audit and capability-based Cloudflare recovery alongside upstream
  Effect collection refactors. Neither is replaced by suppressing disabled datasets.

## 1. `packages/backend/src/services/warehouse/WarehouseQueryService.ts` — internal writes to ClickHouse

**Why:** upstream hard-routes every internal warehouse write (`purpose: "ingest"`) to Tinybird's
Events API, and the ClickHouse client's `insert` always fails ("ClickHouse is read-only for Maple").
Self-hosted there is no Tinybird, so `alert_checks` (alert-rule check history / charts in
notifications), service-map rollups and the audit log were silently dropped
(`WarehouseUpstreamError: Tinybird HTTP transport failed`).

**What:** opt-in only. When `CLICKHOUSE_PROVIDER=clickhouse`, `CLICKHOUSE_URL` is set **and**
`CLICKHOUSE_WRITE_USER` (+ `CLICKHOUSE_WRITE_PASSWORD`) is set, `resolveRoute(…, "ingest")` returns a
`kind: "clickhouse"` config with the write credential, and the ClickHouse client's `insert` POSTs
`INSERT INTO <db>.<table> FORMAT JSONEachRow`. Without `CLICKHOUSE_WRITE_USER` behaviour is byte-for-byte
upstream. Reads still use the SELECT-only runtime user.

**Verify after rebase:** `bun run --cwd packages/backend typecheck`; alert rule `/v2/alerts/rules/:id/checks`
returns 200 with rows; `SELECT count() FROM maple.alert_checks` grows each minute.

## #2 — same-origin API / sync URLs (web)

**Files:** `apps/web/src/lib/services/common/api-base-url.ts`, `apps/web/src/lib/services/common/electric-sync-url.ts`

**Why:** the single-host deployment (`apps/selfhost/compose/`, BRIEF-v4) serves web, API and Electric sync from
one origin behind Caddy (`/_api/*`, `/_sync/*`) and is reached on two hostnames (`monitoring.home`,
`monitoring.entelechia.cloud`). Upstream bakes absolute URLs at build time, so one image could serve only one host.

**Change:** a `sameOrigin()` helper: when `VITE_API_BASE_URL` / `VITE_ELECTRIC_SYNC_URL` start with `/`, resolve them
against `location.origin` at runtime. Absolute values behave exactly as upstream. Opt-in by build env only.

**Verify after rebase:** both files still export the same names; build with `/_api` + `/_sync` and grep the bundle for
`sameOrigin`; browser E2E `verify/e2e-monitoring.ts` on both hostnames.

## #3 — `/infra/proxmox` Infrastructure page (web)

**Why:** the self-hosted cluster is Proxmox VE (3 nodes, ~30 guests). PVE pushes native OpenTelemetry metrics
(`service.name = proxmox-ve`), but upstream has no page for them; the user wanted it "in infra/proxmox just like the
k8s". The page itself is fork-only (`apps/web/src/page/infra-integrations/proxmox/`); these upstream files only
register it.

**Data:** no new backend. Every read goes through the existing `executeRawSql` query-engine endpoint (the dashboard
widgets' path: `$__orgFilter`, validator, row limits). Backups/jobs/storage types are not in PVE's OTel stream; the
selfhost collector (`apps/selfhost/compose/proxmox-backups.py`, cron in CT130, read-only `PVEAuditor` token) writes
them to `maple.proxmox_backups` / `proxmox_backup_jobs` / `proxmox_storage` (DDL `clickhouse/proxmox.sql`).

**Upstream files touched (registration only, each a one-line list entry unless noted):**

- `apps/web/src/shell/nav.ts` — `NavSurface` gains `"proxmox"`; Infrastructure sub-item _Proxmox_ after Kubernetes.
- `apps/web/src/data/infra-surfaces.ts` — `INTEGRATION_IDS` / `PENDING_INTEGRATIONS` gain `proxmox`.
- `apps/web/src/shell/message.ts`, `shell/model.ts` — `Integration` literal + `Integrations` flag `proxmox`.
- `apps/web/src/shell/data.ts` — `LoadProxmoxStatus` (raw-SQL presence: one PVE node sample in the last hour);
  `shell/update.ts` sends it with the other integration statuses. So the nav row appears only where PVE reports.
- `apps/web/src/route/search.ts` (`InfraProxmoxSearch`), `route/app-route.ts`, `route/routers.ts` (route + match
  order before the catch-alls), `page/registry.ts` (page).
- `apps/web/src/view.lazy.test.ts` — sample path `/infra/proxmox` (every registered page needs one).
- `apps/web/src/shell/shell.scene.test.ts` — the expected integration-status command lists include
  `LoadProxmoxStatus`.
- `apps/web/src/page/infra/overview/state.ts` — `NOT_CONNECTED` gains `proxmox: false` (type completeness only;
  the overview tiles are unchanged). Test fixtures `overview.scene.test.ts`, `workloads.scene.test.ts` likewise.

**Not upstream:** `apps/web/src/lab/proxmox-lab/*` (fork lab) now renders the shared `view-parts.ts`; its floating
state toolbar is lab-only and never ships in the route.

**Verify after rebase:** `bunx tsrs --noEmit`; `vitest run src/page/infra-integrations/proxmox src/shell src/lab`;
browser E2E `verify/e2e-proxmox-route.ts` against https://monitoring.home (sidebar row, 3 nodes, guest count =
`pvesh get /cluster/resources --type vm`, Storage + Backups tabs, 0 page errors).

## #4 — "Sign in with Zitadel" (OIDC) beside the root password

**Why:** the operator signs in with the cluster's Zitadel (https://auth.entelechia.cloud) instead of sharing the root
password; the root password stays as break-glass. Upstream auth is `clerk | self_hosted` only.

**Shape:** not a third auth mode. The selfhost Bun server (`apps/selfhost/src/api.ts`, fork-only) answers
`/api/auth/oidc/{config,start,callback}` before the unmodified route graph (`apps/selfhost/src/oidc.ts`, fork-only):
code flow + PKCE S256 + state + nonce in a signed, HttpOnly, 10-min cookie; client_secret_basic code exchange; ID token
verified (RS256 via JWKS, iss, aud/azp, exp, nonce); **fails closed** unless the token carries project role
`MAPLE_OIDC_REQUIRED_ROLE` in `urn:zitadel:iam:org:project:roles`. Then it mints the SAME self-hosted session token the
root login issues (same signer, lifetimes, `root` role), subject `oidc:<zitadel sub>`, and hands it to the web in the
URL fragment (`/#maple_session=…`: never sent to a server or logged; boot moves it to session storage and wipes it). Sign-ins are logged `[oidc] sign-in ok
sub=… email=…`. Off unless `MAPLE_OIDC_ISSUER` + `MAPLE_OIDC_CLIENT_ID` + `MAPLE_OIDC_CLIENT_SECRET` are set.

**Upstream files touched:**

- `packages/auth/src/index.ts` — new export `makeMintSelfHostedSessionForSubject` (reuses `mintSelfHostedSessionToken`;
  nothing existing changes).
- `apps/web/src/platform/auth-api.ts` — `adoptOidcSessionFromUrl` (fragment -> session storage, fragment wiped).
- `apps/web/src/main.ts` — runs it before the stored-session flag is read; sign-in init gets the callback's refusal.
- `apps/web/src/update.ts` — same for entering `/sign-in`.
- `apps/web/src/route/search.ts` — `SignInSearch.oidc_error`.
- `apps/web/src/lib/services/common/auth-mode.ts` — `oidcProvider` from build flag `VITE_MAPLE_OIDC=zitadel`.
- `apps/web/src/page/sign-in/{sign-in,index,view}.ts` — `oidcError` in the model; button + divider above the form.
- `apps/web/src/page/sign-in/sign-in-oidc.scene.test.ts` (new).

**Zitadel side:** project `Maple` (roles asserted + checked on authentication), role `maple-admin`, WEB app (code,
basic), redirects `https://monitoring.{home,entelechia.cloud}/_api/api/auth/oidc/callback`. Client id/secret only in
the CT `.env`.

**Verify after rebase:** `bun test apps/selfhost/src/oidc.test.ts`; `vitest run src/page/sign-in`; `tsrs --noEmit`
(web, packages/auth); E2E `verify/e2e-zitadel-login.ts` (full code flow with a disposable user; role-less user refused).

## #5 — IdP-agnostic OIDC, users table, viewer role, instant revoke (BRIEF-users)

**Why:** Clerk replacement for self-host: the homelab signs in with Zitadel, Noovoleum will use Authentik; people need
a read-only role and an admin needs to cut someone off without waiting for the 12 h / 7 d session cap.

**Server (fork-only, apps/selfhost/src):**

- `oidc.ts` — any OIDC provider via discovery. Env: `MAPLE_OIDC_ISSUER/CLIENT_ID/CLIENT_SECRET` (on), plus
  `MAPLE_OIDC_ROLES_CLAIM` (dotted path; default Zitadel project roles), `MAPLE_OIDC_SCOPES`, `MAPLE_OIDC_ADMIN_ROLE`
  (`maple-admin`; legacy `MAPLE_OIDC_REQUIRED_ROLE`), `MAPLE_OIDC_VIEWER_ROLE` (`maple-viewer`), `MAPLE_OIDC_LABEL`,
  `MAPLE_OIDC_HOSTS`. Claim may be an object keyed by role, an array (Authentik `groups`) or a string; admin wins;
  neither = refused. RS256 + ES256.
  Authentik example: `ROLES_CLAIM=groups SCOPES="openid profile email groups" ADMIN_ROLE="Maple Admins"
  VIEWER_ROLE="Maple Viewers" LABEL="Noovoleum SSO"` (+ the build flag `VITE_MAPLE_OIDC="Noovoleum SSO"`).
- `session.ts` — mints/reads the SAME HS256 self-hosted session the API verifies. admin -> role `root`, viewer ->
  `org:member` (non-admin to every upstream `isAdmin` check); display claims `name/email/idp` the API ignores.
- `users.ts` — Postgres `selfhost_users` (created on api start; not in upstream migrations): sub PK, email, name, idp,
  role, first_seen, last_seen, disabled, sessions_valid_after. Upsert per sign-in; 5 s read cache, invalidated by writes.
- `gate.ts` — in front of the graph (api AND electric-sync): `oidc:*` token disabled or `iat <= sessions_valid_after`
  -> 401 `session_revoked`; viewer non-GET -> 403 `read_only_role` unless the ROUTE is an allowlisted read
  (`route-policy.ts`, matched against `route-table.generated.ts` = every endpoint reflected from MapleApi /
  MapleInternalApi / MapleApiV2 / MapleAiApi; regenerate with `bun src/gen-route-table.ts` after a rebase —
  `gate.test.ts` fails if an allowlisted id disappears). OIDC session renewal is answered by the gate so the renewed
  token keeps role + identity. Members API: `GET /api/selfhost/me`, `GET /api/selfhost/users`,
  `POST /api/selfhost/users/:sub/{disable,enable,sign-out}` (admin; root row fixed; no self-disable).
- `packages/auth` is back to upstream (the #4 mint export was removed; minting lives in session.ts).
- Since run 10 (upstream #2828) sessions are signed with an HKDF key, not the raw root password: `session.ts`
  `sessionKey(env)` mirrors `selfHostedSessionKey` (`MAPLE_SESSION_SIGNING_SECRET` salted with the root password,
  or the root password alone); `api.ts` + `electric-sync.ts` sign/read with it; `session.test.ts` proves a fork
  token resolves through upstream's `makeResolveTenant` both ways (gated: `bun test apps/selfhost/src`).

**Web (upstream files touched):** `page/settings/{model,message,update,view,nav}.ts` (Members tab = `selfhost-members/`
when not Clerk; viewer = non-admin), `page/settings/selfhost-members/*` (new), `platform/selfhost-session.ts` (new:
identity from the token), `platform/auth-api.ts` (`readSessionTokenSync`), `platform/api-clients.ts` (a 401 drops the
tab session -> /sign-in), `shell/view-sidebar.ts` + `shell/view-menus.ts` (chip/menu show the OIDC name + role),
`page/dashboards/list/view.ts` + `page/alerts/hub/view.ts` (viewer: Create/Import/New rule hidden; since run 9
the hub's `headerActions` returns early for a viewer on every tab, since upstream now shows non-managers disabled
controls instead of hiding them), `data/session-tenant.ts` (since run 19 inside upstream's `sessionGrantsOf`:
a viewer holds no grants, so every `readSessionGrants`/`readGrants` caller gets it; since run 20 without reading
the session, so a failed read cannot turn a known viewer back into unknown), `native/context.ts` (since run 20: a
selfhost viewer's `requiresSession` is true, so upstream's native pages read the grants instead of holding every
permission as a self-hosted operator would),
`lib/services/common/auth-mode.ts` + `page/sign-in/view.ts` (button label = `VITE_MAPLE_OIDC`).

**Verify after rebase:** `bun test apps/selfhost/src/{oidc,gate}.test.ts`; `vitest run src/page/settings src/page/sign-in`;
E2E `verify/e2e-users.ts` (Zitadel disposable admin + viewer).

## #19 — Bun alerting scheduler matches ranged crons (`a-b/n`)

`apps/selfhost/src/alerting.ts` replaces Cloudflare cron triggers with a minute loop; its matcher knew only
`*`, `*/n` and lists, so upstream's `"2-59/5 * * * *"` (lanes `vercel`, `cost_sync`, `aws_security`) never fired
self-hosted: cost sources saved but never synced. The matcher lives in `cron.ts` (fork-only); `cron.test.ts`
asserts every cron in `ALERTING_SCHEDULE` fires at least once an hour, so a new cron form fails the gate.
**Verify after rebase:** `bun test apps/selfhost/src/cron.test.ts`; alerting logs show `tick: cost_sync`.

## #6 — durable VCS-sync queue (BRIEF-integrations A2)

Upstream runs GitHub webhook/backfill work on a Cloudflare Queue; selfhost `ports.ts` had `droppingQueue("vcs-sync")`,
so every webhook delivery was acknowledged and then thrown away.

- `vcs-queue.ts` (new) — Postgres table `selfhost_vcs_queue` (created on api start; not in upstream migrations).
  Producer = INSERT; consumer = in-process loop in the api: `FOR UPDATE SKIP LOCKED`, 300 s lease, batch 10, feeds
  the UNMODIFIED upstream `processBatch` (`apps/api/src/vcs-sync-runtime.ts`). ack -> DELETE; retry/throw -> backoff
  10 s, 40 s, 90 s … capped 15 min (never dropped). Also fires upstream's 12 h scheduled sync.
- `ports.ts` — `selfhostPorts(env, vcsSync?)`: the queue producer is injected; the dropping stub remains only as the
  fallback when no PG URL is set.
- `api.ts` — builds the store, `ensureSchema`, passes the producer to the ports, starts the consumer after listen
  (logs `[vcs-queue] on` / `[vcs-queue] off`).

**Verify after rebase:** `bun test apps/selfhost/src/vcs-queue.test.ts`; api log shows `[vcs-queue] on`;
`\d selfhost_vcs_queue` exists in PG.

## #7 — collector processors (BRIEF-integrations D: RES-01 / LOG-04)

`otel/builder-config.yaml` adds `resourceprocessor` and `transformprocessor` (v0.151.0) so the central collector can
normalise every sender: `transform/service-name` (fallback `service.name` from resource keys) and
`transform/severity` (map numeric / empty / non-standard severities to the standard levels). Config lives in
`apps/selfhost/compose/otel-collector.yaml`. **Verify after rebase:** collector image builds; `validate --config`.

## #8 — uptime prober on the LAN (BRIEF-uptime 1)

Upstream runs `apps/scraper` (uptime HTTP/TCP/DNS checks) on its own infra and refuses every private target
(SSRF guard). Self-hosted, the whole point is probing the homelab.

- `lib/safe-fetch/src/index.ts` — **upstream file**. `MAPLE_SELFHOST_PRIVATE_NETWORKS` (comma list of IPv4 CIDRs +
  DNS suffixes, e.g. `192.168.0.0/16,home`): hosts/addresses inside it are not "private" for `parseExternalUrl`,
  `isPrivateAddress` and the pinned guard. Loopback, `169.254/16` (metadata) and `0/8` stay refused even if listed.
  Unset (every upstream deployment, every Worker: no `process.env`) = byte-for-byte upstream behaviour.
  Applies to the api (monitor validation) and the scraper (probe + DNS pinning).
- `apps/scraper/src/UptimeSpans.ts` — **upstream file**. `MAPLE_SELFHOST_UPTIME_TARGET_SPANS=1`: a monitor with a
  `service_name` also exports one SERVER span per check under that service (child of the `maple-uptime` check span,
  same trace, attribute `maple.uptime.synthetic=true`), so every monitored target is listed on Services next to its
  metrics/logs. The check span is unchanged, so the uptime UI/queries are unaffected. Off = upstream.
- `apps/selfhost/dev/build-images.sh` bundles `apps/scraper/src/main.ts` (unmodified entry) into `/app/scraper.js`;
  compose service `scraper` (`dns: 192.168.1.4` AdGuard, `NODE_EXTRA_CA_CERTS` = the CT101 `*.home` cert, so TLS is
  verified, not skipped).

**Verify after rebase:** `bun test lib/safe-fetch apps/scraper`; scraper `/health` 200; `SELECT count() FROM
maple.traces WHERE ServiceName='maple-uptime' AND Timestamp > now() - INTERVAL 10 MINUTE` > 0.

## #9 — status pages without Cloudflare (BRIEF-uptime 1)

Upstream publishes status pages into Workers KV + R2 (`StatusPageStore.fromBindings`) and serves them from the status
Worker; selfhost had `StatusPageStore.inMemory` in the api and no bindings in alerting, so nothing was published.

- `apps/selfhost/src/status-store.ts` (new) — Postgres table `selfhost_status_kv (ns kv|r2, key, value)`; KV/bucket
  shims matching `StatusPageKvNamespace`/`StatusPageBucket` (keyset-paginated `list`).
- `ports.ts` — `StatusPageStore.fromBindings(pg shims)` when `MAPLE_PG_URL` is set (in-memory otherwise).
- `alerting.ts` — passes the same bindings to `runScheduled`, so the escalation lane's `statusPages` tick
  (reconcile, auto incidents, publish sweep, heartbeat) runs.
- `status.ts` — Bun server running `apps/status/src/handler.ts` **unmodified** over Postgres storage.
  Caddy `/s/*` → `status:3478`; `MAPLE_STATUS_ORIGINS` lists the public and LAN origins that may serve
  `/s/<org key>/<slug>`. In-process limits match the Worker's 10 attempts per client and 100 per page per minute.
- `apps/status/src/og-image.bun.ts` — reuses upstream's Takumi renderer with bundled Wasm and fonts. Uploaded
  logos can render inline; remote logo URLs are never fetched from the selfhost network.

**Verify after rebase:** `bun test apps/selfhost/src/status.test.ts` exercises the real PNG route, shared-host
routing and the password page's aggregate budget with in-memory storage. Bundle the status entry point and
check it serves previews with only the packaged assets.

## #10 — log retention: only important logs (BRIEF-uptime 4)

- `otel/builder-config.yaml` — adds `filterprocessor` v0.151.0 to the collector build.
- `apps/selfhost/compose/otel-collector.yaml` — `filter/important-logs` in the logs pipeline (after severity
  normalisation and trace-context lift): keep severity >= WARN everywhere; below WARN keep only logs carrying a trace_id,
  `wazuh-alerts`, Zitadel activity/auth lines, ssh/sudo/su auth lines and Kubernetes `Warning` events; severity-0 lines
  only when they look like errors. (This mirror also carries the BRIEF-traces collector edits made live on CT130:
  level-token severity inference and `transform/log-trace-context`.)
- `apps/selfhost/compose/clickhouse/retention.sql` — raw logs TTL 14 d -> 7 d (superseded by #21: 30 d).

**Verify after rebase:** `validate --config`; isolated collector fed the 15-case fixture keeps exactly the expected 8.

## #11 — status page tiers: core vs informational (BRIEF-tiers 2/3)

**Why:** the user wants a major outage (core services) told apart from informational noise (dev servers, media,
lab). Upstream has no per-component impact: a down monitor is always `major_outage`, auto incidents are hard-coded
`impact: "major"`, and every component drives the banner.

**Design chosen** (brief options, in order): (a) per-component impact does not exist upstream; (c) two pages would
duplicate config and split one view; so **(b) minimal patch keyed on the component GROUP NAME**: a component is
informational when its group starts with `Informational` (`INFORMATIONAL_GROUP_PREFIX`). No schema change, no
migration, no API change; set from `wiring/uptime-targets.yaml` (`tier: info` + an `Informational · …` group,
enforced by `uptime-monitors.py`). Upstream pages never use that prefix, so their behaviour is unchanged. Discord
silence for info is pure config (monitor `destination_ids: []`; the backing alert rule still opens/resolves its
incident, so status-page auto incidents still work).

**Upstream files touched:**

- `packages/domain/src/status-page.ts` — `isInformationalGroup`; `deriveComponentStatus({informational})` (down ->
  `degraded`); `overallStatus` (banner) ignores informational components; **fix** `uptimePercent` counts failed
  checks (upstream counted only checks while the monitor was already down, so an orange "degraded" day showed
  "100% uptime"); `rowStatus` = row/group icon is at least degraded when today's bar has failures.
- `packages/backend/src/services/status-pages/auto-incidents.ts` — reads `group_name`; impact `minor` when every
  component of that monitor on the page is informational, else `major`.
- `packages/backend/src/services/status-pages/StatusPageSnapshotBuilder.ts`, `packages/status-page/src/preview.ts`,
  `apps/web/src/page/status-pages/shared/derive.ts` — pass `informational` to `deriveComponentStatus`.
- `packages/status-page/src/{page,select,script,styles}.ts` — row/group icons from `rowStatus`; hero "Affected" lists
  core only; one `Informational · does not affect the overall status` divider before the first informational group;
  the client script's window uptime uses failures (same as the server).
- 2026-11-17 (run 8): upstream moved the hero call into `renderPageHero` and made the System status panel a
  `flatMap` with an `onlyId` filter; the core-only "Affected" filter now lives in `renderPageHero`, and the divider
  renders only on the full panel (not the single-component preview). Upstream's new `statusReason` (editor) treats a
  down informational monitor's `degraded` as the monitor's own status, so it gives no reason (derive.test.ts).
- Tests: `packages/domain/src/status-page.test.ts` (upstream uptime expectation 99.5 -> 99 = the new semantics, + tier
  cases), `packages/status-page/src/render.test.ts` (divider/hero/icon), `packages/backend/src/services/alerts/
  AlertsService.uptime.test.ts` (minor vs major auto incident). Negative controls: each of the 5 behaviours sabotaged
  -> a test went red.

**Verify after rebase:** `vitest run` in packages/domain, packages/status-page, and
`packages/backend src/services/alerts/AlertsService.uptime.test.ts src/services/status-pages`; `tsrs --noEmit` in
domain/status-page/backend/web; live: an info monitor down shows "Degraded performance" under Informational, banner
stays operational, no Discord message.

## #12 — uptime failures are not error issues (BRIEF-tiers simulation finding)

**Why:** every failing check produced spans with `StatusCode = Error` (the `maple-uptime` check span and, with
PATCHES #8, the SERVER target span under the monitored service). Maple's error tracker turned them into error issues
and the org error-notification policy posted "Error Rate · in <service>: Triggered" to Discord — so an
**informational** monitor still pinged Discord, and core monitors pinged twice. Uptime alerting belongs to the
monitor's own rule (which honours its destinations / tier).

- `apps/scraper/src/UptimeSpans.ts` (fork-only target span, PATCHES #8) — target span status UNSET (`code: 0`); the
  check span keeps Error so uptime history/queries are unchanged.
- `packages/query-engine/src/ch/queries/errors.ts` — **upstream file**: the three error-tick scans
  (`errorTickIssuesQuery`, `errorTickFirstErrorMinuteQuery`, `errorTickBootstrapIssuesQuery`) skip
  `ServiceName = 'maple-uptime'` (upstream's prober is the same service; its failures are uptime incidents already).
  Error _pages_ still show them; only issue creation/notification skips them.
- Tests: `apps/scraper/src/UptimeTargetSpans.test.ts`, `packages/query-engine/src/ch/queries/errors.test.ts`
  (both red when the change is removed).

**Verify after rebase:** `vitest run` in apps/scraper + packages/query-engine; a dead-port test monitor produces no
"Error Rate" Discord message.

## #13 — monitor tier drives the Alerts page (BRIEF-alerts 1)

**Why:** every uptime monitor is backed by a hidden alert rule hard-coded `severity: "critical"`
(`uptimeRuleFields`). #11 only changed the status page and Discord routing, so informational monitors (printer,
Minecraft, Readarr at replicas=0, ...) still showed as red **Critical** "firing" on the Maple Alerts page.

**Design:** a real per-monitor flag instead of the #11 group-name convention (the Alerts page has no status-page
context). `uptime_monitors.tier` = `core` | `info`, default `core` (= upstream behaviour for every existing and every
upstream-created monitor).

- `core` → backing rule as upstream: `critical`, opens once the monitor is down (`failures_to_down`), resolves on one
  healthy check.
- `info` → backing rule kept **disabled** (`enabled = monitor.enabled && tier != "info"`). The monitor still probes and
  feeds uptime history and status pages (where #11 renders it degraded/minor). Upstream's disabled-rule sweep resolves
  any incident that was open when a monitor is demoted. No alert, no notification, no Alerts-page entry. Not
  "warning + no destinations": a warning is still "firing" on the Alerts page, which is what the user objected to.
  Consequence: status-page auto incidents are no longer opened for info monitors (they hang off the alert incident);
  the component still shows degraded.

**Upstream files touched:**

- `packages/db/src/tables/uptime.ts` — column `tier text not null default 'core'`;
  migration `packages/db/drizzle/20261103172002_uptime_monitor_tier/` (generated by `effect-orm generate`).
- `packages/domain/src/http/v2/uptime-monitors.ts` — `UptimeMonitorTier`; optional `tier` on the monitor, create and
  update params (optional on the response so older clients/fixtures still decode).
- `apps/api/src/routes/v2/uptime-monitors.http.ts` — maps `tier` both ways.
- `packages/backend/src/services/alerts/AlertRuleModel.ts` — `uptimeRuleFields({ tier })`.
- `packages/backend/src/services/uptime/UptimeMonitorsService.ts` — reads/writes `tier`; a tier change rewrites the
  backing rule. `UptimeAlertSource.ts` — rule backfill honours the tier.
- Tests: `UptimeMonitorsService.test.ts` ("backs a core monitor with a critical rule and keeps an info monitor's rule
  disabled"), `AlertsService.uptime.test.ts` ("an info monitor that is down opens no incident, and demoting a core one
  resolves it"). Both red when the mapping is removed; the first also when the tier-change detection is removed.

**Config:** deploy repo `wiring/uptime-targets.yaml` `tier:` → `wiring/uptime-monitors.py` sends `tier`.

**Verify after rebase:** in packages/backend `vitest run src/services/uptime/UptimeMonitorsService.test.ts
src/services/alerts/AlertsService.uptime.test.ts`; `tsrs --noEmit` in backend/api/domain; live: an info dead-port
monitor never appears under Alerts, a core one appears as Critical after `failures_to_down`.

## #14 — dead vs alive services + Proxmox storage per host (BRIEF-model 1/3)

**Why:** the homelab has retired apps, stopped guests and throwaway test containers, and the Services list
showed them all the same as live ones. Proxmox node-local storages (`local`, `local-lvm`, `local-zfs-vms`)
share a NAME across nodes; the page mashed every node's disk into one row (max used / max total of mixed disks).

**Services list (alive / stale / dead):** one extra raw-SQL read through the query engine's `executeRawSql`
(the `/infra/proxmox` path; no new backend): newest trace / log / metric row per service. Uptime target
spans (PATCHES #8) count only when the check passed (`maple.uptime.ok`), and k8s workload-state gauges
(`k8s.deployment.*` etc., emitted forever for scaled-to-zero apps) never count, so a probe against a dead
target cannot keep it "alive". Older than the raw windows, the hourly rollups answer at hour grain.
State: alive (<15 min) / stale (<24 h) / dead (older, or nothing in 30 days). Dead rows are hidden by
default behind a `?dead=true` toggle ("Show dead (N)" checkbox next to the grouping switch, footer reads
"· N dead hidden"); stale and dead rows carry a "stale|dead · last seen …" badge; a failed or in-flight
liveness read hides nothing (unknown ≠ dead).

**Proxmox storage:** `STORAGE_SQL` now groups by `(storage, node)`; `assembleStorage` collapses shared
stores into one entry (nodes union, used/total max — same pool reported by every node) and keeps local
stores one entry per node. The Storage tab groups them: "Cluster storage" header once, then one header per
host; the compact panel and the "Fullest storage" rail label local stores `node · name`.

**Upstream files touched:** `apps/web/src/route/search.ts` (`dead` param), `page/services/list/{model,
message,command,update,derive,view,view-table}.ts`, new fork-only `page/services/list/liveness.ts`,
`page/infra-integrations/proxmox/{data,view-parts}.ts` + the route's scene test. Config side (deploy repo):
`wiring/service-groups.yaml` + `wiring/service-groups.py` render the CT130 collector's
`transform/service-namespace`, which stamps `service.namespace` = the same groups (core, monitoring,
services-critical, services-auxiliary, dev, infra-hosts) so the Services page groups/filters by them.

**Verify after rebase:** `vitest run src/page/services/list src/page/infra-integrations/proxmox`;
`tsrs --noEmit` (web); live: a dead service (e.g. a retired app inside a 7 d window) is hidden until the
toggle; /infra/proxmox Storage tab shows `akasha/local` style rows.

## 15. Services sparklines sized at first mount (UI lag)

**Why:** Services (~60 rows x 2 sparklines) drew every sparkline at the 320 px fallback, then rebuilt it
at 32 px, doubling canvas and layout work. **Upstreamed:** the `chart-mounts.ts` first-mount sizing merged
upstream as MapleTechLabs/maple#2498 (absorbed in run 5, file now identical to upstream). **Still fork:**
`packages/ui/src/lib/format.ts` caches immutable rate Intl formatters; bench entry
`apps/web/src/lab/entries/bench/ui-lag.ts`. **Measured:** desktop readiness 17.8 s -> 14.8 s.
**Verify after rebase:** web vitest + `format-rate-cache.test.ts`; Services sparklines render 32 px.

## 16. Setup audit: all-kind parents, native-scope applicability, CI environment

**Why:** TRC-01 joined parents through the service-map projection, which drops Internal spans, so real
parents read as missing; LOG-01/02 and STAT-02/04 treated synthetic `maple-uptime` probe spans as native
tracing; GitHub CI spans had no environment (RES-03). **Change:** orphan join reads deduplicated all-kind
parent identities from raw `traces`; a narrow raw native-scope profile (ScopeName != maple-uptime) feeds
those four checks only, unclassified services keep prior behaviour; CI OTLP resource sets
`deployment.environment.name=ci`. **Verify after rebase:** domain setup-audit tests,
query-engine-integrations SQL baseline, `setup-audit.clickhouse.e2e.test.ts`, CiTraceService tests.

## 17. Cloudflare datasets the plan does not include

**Upstreamed in #2862 (`aac5c9655`), absorbed in run 11.** No fork code remains for this patch.
The shared capability predicate still uses explicit denial, not plan names. Discovery and zone-watch
resume respect denial; settings refresh preserves it on unknown answers and recovers on a definitive
allow. CFG-INTEG-02 lists unavailable datasets even on a pass, without masking real errors.
**Verify after rebase:** CloudflareAnalyticsService, SetupAuditService and CFG-INTEG-02 suites.

## 18. `/infra/atlas`: MongoDB Atlas page — projects, clusters, members (web)

**Why:** Atlas's Prometheus integration already lands 30 `mongodb_*` gauges per member in `metrics_gauge`
(one series per `service.instance.id`), each carrying the Atlas hierarchy as labels (`org_id`,
`group_id`/`group_name` = the project, `cl_name`, `rs_nm`, `provider`, `region`), but no page read them,
so the page listed members without their cluster or project.
**Change:** route `apps/web/src/page/infra-integrations/atlas/` rebuilt on the Proxmox anatomy (#3): stat
rail (members up, connections, ops/s, lock queue, max resident memory), a **Clusters** table (one row per
cluster, by project: name with its replica sets, project with its id, provider · region, members up,
primaries, connections, ops/s, queue), then one **member table per cluster** under a heading that names
the project (role, zone, connections plus a 6 h sparkline, ops/s with the op mix, resident/cache, oplog,
asserts/s); member cards below `md`. `clustersOf` groups members by organization, project and cluster; a
member without `cl_name` falls back to its replica set. A cluster is healthy when every member reports
and is a primary or a secondary (the badge for any other state reads `Other state`, since a recovering or starting member is still in its set), and every replica set has exactly one live primary. The subline counts replica sets and claims no
cluster type: Atlas numbers every set `shard-N` (its discovery example names a three-member cluster
`…-shard-00-0X`), and `cl_role` reads `shardsvr` on a cluster that has one replica set and no router
or config-server series. The member table's lanes switch on the page column's width
(`@min-[…]/page:`, as the kit's `metricGrid` does), each threshold at what its lanes need plus 56 px (the
trend and oplog lane plus 52, so a 1280 px window with the sidebar open keeps it), and the legend follows the op mix lane, so neither table scrolls sideways and no legend shows without its
lane (measured with device emulation at every fourth pixel width from 360 to 1560).
Reads through
`executeRawSql` with `$__orgFilter` like Proxmox (`runSql` exported from `proxmox/data.ts`); counters are
cumulative gauges, so rates are the 15-minute delta over its span, floored at 0 on a restart. Sidebar
row under Infrastructure gated by `atlas` integration presence (one `mongodb_up` sample in the last
hour). Registered in `infra-surfaces.ts`, `shell/{model,nav,data}.ts`, `route/{search,app-route,routers}.ts`,
`page/registry.ts`. The route's older files are also converted to Effect idioms (`Arr`/`Str`/`Order`)
and oxfmt layout, which is why the diff is larger than the feature: apps/web lint rejects native array
and string methods.
**Not exercised:** no sharded cluster reports in this warehouse, so that path rests on the rule and its
tests only. The read assumes one process per `service.instance.id` (host and port); a router (`mongos`, no
`rs_state`) reporting there would be listed as a member with badge `Other state` and turn its cluster red, while a
config server is itself a replica set (its own `rs_nm`) and would count as one. None report today.
**Not shown:** tier, backup state and alerts are not in the Prometheus integration and need the Atlas
Admin API. Atlas's integration does export `mongodb_info` (server version, process type) and
`hardware_*` (disk, CPU, memory); this scrape lands neither, so showing them is a collector change.
**Loading rail:** the kit's `statRailLoading` tiles carry fixed-width bars, which pushed the page column
1–21 px sideways at 768–872 px viewports while the page loaded (before this change too). The page passes
`overflow-hidden`, as two services-detail pages do; the kit file is upstream's and is not touched. The tile's
hover title (`titled`) is likewise set on the page for the same reason. The fork's Proxmox and PostgreSQL pages
call the same rail without `overflow-hidden`; unmeasured, left as is.
**Verify after rebase:** `atlas.scene.test.ts` (`rawSqlIssue` on all four statements, grouping across
two projects, the primary rule for one and for several replica sets), shell/route/view.lazy
tests; `/lab/atlas?state=live|multi|offline|degraded|empty|loading` at 1440, 1280, 1024, 900, 390 and 360 px
(a phone shot needs device emulation: headless Chrome's narrowest window is 500 px);
`/infra/atlas` shows the live project and cluster with 3 members and one Primary.

## #20 — Source map storage is unavailable on Bun without a durable bucket

Upstream's API graph requires `SourceMapBucket` and `SourceMapReadBucket` even for requests that
never touch source maps. Selfhost supplies both ports: reads find no maps, and bucket writes, deletes,
and listings fail explicitly rather than accepting uploads into volatile storage. No new backend or
storage is configured. `apps/selfhost/src/ports.test.ts` checks the read and upload behavior.

## #21 — Retention: 30/30/90 raw, 3-year hourly rollups, hourly metrics rollup (selfhost compose only)

**Why:** the owner wants detailed logs and traces for 30 days, raw metrics for 90 and hour-grain history for
3 years. CT140 is local NVMe now (no Ceph/SeaweedFS budget), so the BRIEF-v4 / #10 cuts (7/14/30) are lifted
back to upstream's raw tiers. Upstream has no general metrics rollup: past 90 days only trace-derived RED
and AWS hourly rows survive. **Change (no upstream source touched):**

- `apps/selfhost/compose/clickhouse/retention.sql` — raw logs/traces 30 d, raw metrics 90 d; 13 hourly rollup
  tables 365 d -> 1095 d. Header documents the one-time `materialize_ttl_recalculate_only` step needed after
  RAISING a TTL (with `ttl_only_drop_parts=1`, `MODIFY TTL` alone binds only new parts; rehearsed on the
  pinned image: control dropped at the old expiry, treated part kept).
- `apps/selfhost/compose/clickhouse/metrics-rollup.sql` (new) — `maple.metrics_hourly` (AggregatingMergeTree,
  per series per hour: Min/Max/Sum/Count + argMax Last, temporality and monotonic kept for counters, 1095 d)
  fed by `metrics_hourly_{gauge,sum}_mv`. Fork DDL outside the numbered migrations so upstream syncs never
  collide; read with raw-SQL widgets (`$__orgFilter`). Histograms are not rolled up.
- `apps/selfhost/compose/compose.yaml` — `ch-retention` also mounts and runs `metrics-rollup.sql`.

**Verify after rebase:** `ch-retention` logs `retention-applied`; `SELECT count() FROM maple.metrics_hourly WHERE
Hour >= now() - INTERVAL 2 HOUR` > 0; rehearsal `.hermes/plans/maple-metrics-rollup-rehearsal.sh` (rollup equals
raw across two inserts and a merge). If an upstream migration recreates a raw or rollup table, re-run
`ch-retention` and the recalculation for that table.

## #22 — AWS cost shows gross usage; credits are rows of their own (upstream source touched)

**Why:** Cost Explorer nets credits into each service's `UnblendedCost`, so an account paid by promotional
credits reads near zero (Noovoleum: ~$3.2k/month usage, ~$2.3k/month credits, Cloud Cost showed the ~$0.9k net).
**Change:** `packages/backend/src/services/cost/providers/aws/`

- `cost-explorer.ts` — the by-region and by-usage-type pulls filter `Not RECORD_TYPE=Credit`; one more request
  per pull reads `RECORD_TYPE=Credit` by SERVICE x REGION.
- `normalize.ts` — `creditRows`: negative `chargeCategory: "credit"` rows under cloud service and category
  `Credits`, the credited service as usage type (under their own service they would net back in, as before).
- `fake-cost-explorer.ts` — understands `Not`/`And`/`RECORD_TYPE`; tests prove usage stays gross and all rows
  still sum to the billed net.
- `packages/query-engine/src/ch/queries/cost.ts` — the breakdown's `sortBy: "cost"` orders by `costSize`
  (|cost|), so a large negative `Credits` keeps its own chart series instead of folding into "Other".

Cost per pull: 1 request more (about +1 Cost Explorer request a day, $0.01). Rows synced before this stay net
until their days are re-pulled (head 4 days, weekly settle of the open months; reset the source's
`backfill_date` to re-pull older history).

**Verify after rebase:** the `src/services/cost/providers/aws` tests in `packages/backend`; on a credited
account, Cloud Cost grouped by service shows `Credits` negative and the rest matching Cost Explorer with
`RECORD_TYPE != Credit`.

## #23 — MongoDB Atlas as a Cloud cost provider (credential paste, Atlas invoices)

**Why:** the owner wants Atlas spend on the Cloud cost page next to AWS/GCP/PlanetScale. Upstream has no
MongoDB provider. Built as the OpenAI/Morph shape (a pasted credential, the shared cost connection store,
one `Record<CostProvider,…>` slot in every consumer), so nothing upstream is reworked: the provider union
gains `"mongodb"` and every exhaustive map gains one entry.
**Change (upstream files touched = the provider lists):**

- `packages/domain/src/cost.ts` — `"mongodb"` in `CostProvider`.
- `packages/domain/src/http/mongodb-cost.ts` (new) — `MongodbCostApiGroup` (`PUT/DELETE /internal/cost/mongodb`),
  registered in `http/internal-api.ts`, exported from `http/index.ts`.
- `packages/backend/src/services/cost/providers/mongodb/` (new) — `mongodb-costs-api.ts` (service-account
  OAuth `POST /api/oauth/token` client_credentials, `GET /api/atlas/v2/orgs`, `invoices`, `invoices/:id/lineItems:search`;
  redirects never followed; every failure a `MongodbCostsError` with a `kind`), `normalize.ts`
  (`cost_daily` rows per usage day × `<project>/<cluster>` × SKU, cents → USD, newest 2 days `estimated`),
  `MongodbCostProvider.ts` (one token per source cached 1 h, a retired token replaced once, pages capped),
  `fake-mongodb.ts` + tests.
- `MongodbCostConnectionService.ts` (new) — `set` validates the paste (`<clientId> <clientSecret>`), checks it
  with Atlas (token → one organization → one page of invoices), seals it in `cost_connections`, makes the
  `cost_sources` row; `remove` deletes both. Wired in `cost-connection-sources.ts`, `sync-plan.ts` profile
  (12 months history, `lagDays: 1`), `CostSyncService.ts` adapters, `apps/api/src/routes/internal/mongodb-cost.http.ts`
    - `runtime/http-graph.ts`. No DB migration (`cost_connections.provider` is unbounded text).
- Web `apps/web/src/page/cost/*` — `providers.ts` (MongoDB Atlas, cloud group), `credential-sources.ts`
  (field help: Organization Billing Viewer role + API access list), `command.ts` Save/Remove, the add/replace/remove
  cases in `view-add-source.ts`/`view-sources.ts`/`update.ts`/`view.ts`, `lab/cost-fixture.ts` source.
  **Selfhost:** the two routes land in `route-table.generated.ts` (regenerated, 711 → 713) and are refused for
  viewers by the default non-GET rule; the sync lane reaches `cloud.mongodb.com` from the alerting worker (same
  egress as the other cloud providers).
  **Verify after rebase:** `bun run --cwd packages/backend test src/services/cost`, `bun run --cwd apps/web test src/page/cost`,
  `bun run --cwd apps/api typecheck`; after a sync: Cost page → Add a source → MongoDB Atlas → paste a service
  account → the source row shows the organization; next sync fills daily rows per cluster.

## #24 — An infrastructure push source reads healthy when its series arrives, whichever key carried it

**Why:** on the company Maple the Atlas scrape runs in the shared ClickStack collector, which forwards to
ingest under the org's default key, so the `mongodb_atlas` source row's `last_used_at` never moved and Sources
showed "Waiting for data" while `/infra/atlas` had three live members. The same holds for any `proxmox` or
`postgresql` sender a collector hosts: upstream dates a push source's arrival only by its own token.
**Change (upstream file touched = `SourcesService.ts`):**

- `packages/query-engine/src/ch/queries/source-presence.ts` (new) — `gaugeMetricLastSeenQuery` /
  `sumMetricLastSeenQuery`: `max(TimeUnix)` of one series over a window (org-filtered).
- `SourcesService.ts` — `Effect.serviceOption(WarehouseQueryService)`; `arrivalsOf` reads the newest sample of
  each infrastructure push platform's signature series (`proxmox_node_uptime` gauge, `mongodb_up` gauge,
  `postgresql.backends` sum) over the push window (24 h) and hands it to the row's health as `deliveredAt`,
  the override AWS streams already use. A missing series leaves the row on `last_used_at`; a failed read is a
  missing date, not a failed list. `list` and `get` apply it. Tests build the service without the warehouse, so
  nothing changes there; one test provides a stub and asserts healthy + `lastDataAt`.
- `apps/api/src/runtime/service-graph.ts`, `apps/ai/src/mcp/tools/runtime-services.ts` — `SourcesService.layer`
  is provided `WarehouseQueryService.layer` (the same layer object as its sibling entry, so one instance).
  **Selfhost:** the company Maple's Sources row for MongoDB Atlas turns "Receiving" on the next list; no migration,
  no route (the route table is unchanged).
  **Verify after rebase:** `bun run --cwd packages/backend test src/services/org/SourcesService`; on the company
  Maple, Sources → MongoDB Atlas shows Receiving with a fresh time while the collector keeps sending under the
  default key.

## #25 — Twilio as a Cloud cost provider (credential paste, usage records)

**Why:** the owner wants Twilio spend (SMS, voice, numbers) on the Cloud cost page. Built as the #23 shape:
the provider union gains `"twilio"` and every exhaustive map gains one entry.
**Change (upstream files touched = the provider lists):**

- `packages/domain/src/cost.ts` — `"twilio"` in `CostProvider`; `http/twilio-cost.ts` (new) —
  `TwilioCostApiGroup` (`PUT/DELETE /internal/cost/twilio`), registered in `http/internal-api.ts`, exported from
  `http/index.ts`.
- `packages/backend/src/services/cost/providers/twilio/` (new) — `twilio-costs-api.ts` (classic REST API with
  Basic `AccountSid:AuthToken`: `GET /2010-04-01/Accounts/{Sid}.json`, `GET …/Usage/Records/Daily.json?StartDate&EndDate&PageSize=1000&Page=n`;
  redirects never followed; every failure a `TwilioCostsError` with a `kind`), `normalize.ts` (one `cost_daily`
  row per usage day × top-level product category; Twilio's usage records carry a charge as a **positive**
  price (its Message/Call resources are the negative ones): a zero price is not a charge and a negative one is
  a credit kept with its sign — the first real pull (2026-11-29, Noovoleum) read every charge as a credit under
  the old negative-price rule and stored 120 charge-less days; an unreadable price fails the pull; the API's lowercase `price_unit` (`usd`) is stored uppercased like every other provider, since a cost read matches `Currency` exactly; a hyphenated subcategory is dropped when its
  parent category is reported beside it, the `total`/`totalprice` summaries always — kept they would count the
  same money twice; newest day `estimated`), `TwilioCostProvider.ts` (pages by `Page` until no `next_page_uri`, capped at 20 pages per query, no
  billed requests; the window is split into queries of at most 31 days (`MAX_QUERY_DAYS`) because a new
  source's first pull spans two months and one query over those exceeded the cap on 2026-11-28, leaving the
  Noovoleum source `too_large` on every sync with no row), `fake-twilio.ts` + tests.
- `TwilioCostConnectionService.ts` (new) — `set` validates the paste (`AC…` Account SID + token, printable,
  separated by whitespace), checks it with Twilio (the account resource proves the credential, one day of
  usage records proves the usage read), seals it in `cost_connections`, makes the `cost_sources` row; `remove`
  deletes both. Wired in `cost-connection-sources.ts`, `sync-plan.ts` profile (12 months history,
  `lagDays: 1`), `CostSyncService.ts` adapters, `apps/api/src/routes/internal/twilio-cost.http.ts` +
  `runtime/http-graph.ts` + `runtime/service-graph.ts`. No DB migration.
- Web `apps/web/src/page/cost/*` — `providers.ts` (Twilio, cloud group, `TwilioIcon`), `credential-sources.ts`
  (field help: Twilio Console → Account Info), `command.ts` Save/Remove, the add/replace/remove cases in
  `view-add-source.ts`/`view-sources.ts`/`update.ts`/`view.ts`, `lab/cost-fixture.ts` source, scene test.
  `packages/views/src/ui/icons.generated.ts` gains `TwilioIcon` (brand mark, four dots).
  **Selfhost:** the two routes land in `route-table.generated.ts` (regenerated) and are refused for viewers by
  the default non-GET rule; the sync lane reaches `api.twilio.com` from the alerting worker.
  **Verify after rebase:** `bun run --cwd packages/backend test src/services/cost`, `bun run --cwd apps/web test src/page/cost`;
  after a sync: Cost page → Add a source → Twilio → paste the Account SID and auth token → the source row shows
  the account; compare the first month's total with the Twilio console's usage page (categories summed are the
  top-level ones only).

## #26 — Twilio delivery as logs: the selfhost `twilio` exporter and push platform

**Why:** the owner wants Twilio message and call delivery in Maple so that undelivered SMS and failed calls
become alertable. Twilio exposes no metrics endpoint to scrape, so a Maple-side service polls its logs and
pushes one OTLP log per record; the record's status decides the severity, and Maple's error issues and alerts
do the rest.
**Change:**

- `apps/selfhost/src/twilio.ts` (new, plain Bun) — polls `Messages.json` / `Calls.json` (`DateSent>=` /
  `StartTime>=` the cursor's day, newest first, ≤ 10 pages of 1000), takes records created since the cursor
  minus a 5-minute overlap that it has not yet pushed in that `sid|status|date_updated`, and pushes them as
  one OTLP/HTTP JSON batch to `MAPLE_INGEST_URL/v1/logs` with `MAPLE_TWILIO_TOKEN` (a `twilio` source's token;
  falls back to the org ingest key). `failed`/`undelivered` are ERROR, a call's `busy`/`no-answer`/`canceled`
  WARN, everything else INFO; the log is dated by the status change. Attributes carry sid, status, direction,
  from, to, error code/message, price, segments, send latency (ms) or call duration — never a message body.
  The state file (`TWILIO_STATE_PATH`) advances only after ingest takes the batch. `/health` on `PORT` (3479).
- `packages/primitives/src/index.ts` — `"twilio"` in `PUSH_SOURCE_PLATFORMS`; `packages/domain/src/source-health.ts`
  `twilio: PUSH`; `apps/ai/src/mcp/tool-descriptors.generated.ts` regenerated. Web Sources: `platforms.ts` tile,
  `view-picker.ts` (cloud group), `view-push-rail.ts` (lands in Errors), `snippets.ts` (the compose service).
- `apps/selfhost/dev/build-images.sh` bundles `twilio.js`; `apps/selfhost/compose/compose.yaml` service
  `twilio-exporter` under compose profile `twilio` (bind mount `/srv/maple/twilio` for the state).
- Tests: `apps/selfhost/src/twilio.ts` pure parts (`twilio.test.ts`), `snippets.test.ts`.
  **Selfhost:** on with `COMPOSE_PROFILES=twilio` and `TWILIO_ACCOUNT_SID`/`TWILIO_AUTH_TOKEN` (secrets) plus
  `MAPLE_TWILIO_TOKEN` from Sources → Connect a source → Twilio. The company Maple needs the same three secrets in
  its stack (owner) and its compose service added in `infra-deploy-docker`.
  **Verify after rebase:** `bun test apps/selfhost/src`; with the profile on, Logs → service `twilio` shows one
  entry per message; send to an invalid number → an ERROR log with `twilio.error_code` 21211 and an error issue.

## 27. Alert rule state fence reads timestamps at the driver's precision (upstream source touched)

**Why:** `AlertsService.ts` flushes every rule's state rows in one claim-fenced statement
(`upsertStatesUnderClaim`, upstream #1552). The claim holds `alert_rules.updated_at` and
`alert_rule_claims.last_scheduled_at` as epoch milliseconds (what the driver gives), and the SQL fence compared
the columns to the millisecond value with `=`. A rule edited through a raw-SQL path (`updated_at = now()` keeps
microseconds) therefore never matched, so its state flush was fenced out on every tick with only a WARN
("Alert rule claim lost mid-evaluation"), no error and no state row. The homelab's "Anomaly detection" rule sat in
that state from 2026-11-19 to 2026-11-30 (found during the run-18 CT130 acceptance); three disabled uptime rules
carry the same `updated_at` shape.

**Change:** `packages/backend/src/services/alerts/AlertsService.ts` — the fence's two comparisons read "same
value" as the same millisecond (`>= ms - 1 ms and < ms + 1 ms`, which holds whether the driver floors or rounds).
The edit fence itself is unchanged: an edit moves `updated_at` by whole milliseconds and still drops the write
(the scheduler suite's "edited before its flush" case). Test: `AlertsService.claim-fence.test.ts` (red on the
old comparison: a microsecond `updated_at` and a microsecond claim touch both fence the flush out).

**Verify after rebase:** `bun run --cwd packages/backend test src/services/alerts/AlertsService.claim-fence.test.ts`
(runs in the gates beside the status-page tier suite); live: a rule with a microsecond `updated_at` writes its
state on its next tick after the deploy, then on every state change or the state heartbeat (4.5 minutes), and
alerting logs no `claim lost mid-evaluation` for it.
Upstream fix candidate (`pr/` branch off upstream/main carrying only the fix and its test).

## #28 — Figures beside the percents: every infra percent — tables, cards and charts (web + query)

**Why:** the owner's ask (2026-12-02): "A lot of infra/host metrics doesn't show actual CPU and memory use
and instead only show memory/cpu %. We want direct numbers to show too." The hosts list and the host detail
page showed `system.cpu.utilization` and `system.memory.utilization` as bare percents, the overview's host
findings read "memory 54%" with nothing to multiply, and on a phone the hosts list showed no meter value at
all (the Usage lane sat past the table's scroll edge).

**Data:** the hostmetrics receiver also sends `system.cpu.logical.count` and `system.memory.usage` (bytes by
state). It sends no memory total, and its states do not sum to one (`cached` includes `slab_reclaimable`), so
the total is used bytes ÷ the used share of the same window. On the homelab both metrics land in
`metrics_sum` (its agent emits them as sums); a Prometheus-shaped shipper's gauges land in `metrics_gauge`,
so both tables are read. A host that sends neither keeps percents only; one that sends only memory bytes
shows the memory figure and no core figure (the homelab's `fxk3s-*`, `adguard` send no core count).
Nothing is invented for a host that sent no figure. Disk bytes are the fullest mount's (the one `diskPct`
already reads): used and used + free from `system.filesystem.usage`, the percent's own base (reserved root
blocks left out, as `df` Use%); a host that sends only `system.filesystem.utilization` (a share) has none.

**Change:**

- `packages/query-engine/src/ch/queries/infra.ts` (upstream file) — `listHostsQuery` and
  `hostDetailSummaryQuery` left-join `hostAbsoluteQuery()`: per host, window averages of the core count and
  `used` bytes from both metric tables, every host in the org (the metric names decide the rows read; a host
  filter would only re-embed the page subquery per branch). `memoryTotalBytes` is used bytes ÷ the row's
  `memoryPct`, 0 when either is absent, so used / total agrees with the percent. Cost on the homelab
  warehouse (18 hosts, 1 h, 3 runs each): rows_read 5.03 M → 6.83 M, elapsed 0.33–0.51 s → 0.37–0.39 s;
  `talos` total 16,769,507,328 B = its `MemTotal` from `/proc/meminfo`. `hostDiskPctQuery` carries the
  fullest mount's `diskUsedBytes` / `diskTotalBytes` (`argMaxIf` on the same mount and freshness rule as
  `diskPct`) at no extra scan: homelab 19 hosts, 1 h, rows_read 3,769,981 before and after; used / total =
  `diskPct` on every host.
- `packages/domain/src/http/query-engine.ts` — `HostRow` and `HostDetailSummaryResponse.data` gain
  `cpuCores`, `memoryUsedBytes`, `memoryTotalBytes`, `diskUsedBytes`, `diskTotalBytes` as optional keys (0 or
  absent = not sent): a web image
  built with them decodes a response from an API image built without them and shows percents only. The API
  decodes query rows straight into these (`serve.rows` / `serve.first`), so no route changes; `apps/ai`'s
  eval world fills them.
- `apps/web` — `meterRows` (`page/infra/kit/meter-rows.ts`) takes an optional `detail` per row: a fixed
  112 px figure lane right of the percent. Every row of a group with any figure keeps that lane (empty where
  it has none), and `figureLane: true` keeps it for a group with no figure at all, so a table or card grid
  draws every bar at one length and every percent in one column (the hosts table and node cards set it).
  Hosts list: the Usage lane is 328 px and reads "CPU 94% 7.52 / 8 cores", "MEM 62% 9.9 GB / 16.0 GB",
  "DSK 41% 41.0 GB / 100 GB". Its lanes key on the page column (`@min-[N]/page`, which the sidebar narrows),
  not the viewport: Usage from 800 px, Load from 896, Last seen from 456 (each the lanes' sum plus 56 of
  slack); without the Usage lane the same meters render under the host name. The two lab frames that
  render the table declare `@container/page` as `dashboardPage` does. Host detail: the CPU, Memory and Disk
  tiles' subline is the figure; "warn ≥ 80%" stays where none was sent. Overview findings: "CPU 94%
  (7.52 / 8 cores), memory 62% (9.9 GB / 16.0 GB), disk 41% (41.0 GB / 100 GB)". `formatMemoryOfTotal` is
  `formatBytesUsedOfTotal` (memory and disk).
- `apps/web/src/page/infra-integrations/proxmox/view-parts.ts` (#3's page) — node cards show "2.37 / 8 cores"
  and "35.0 GB / 45.0 GB" (ZFS ARC left out, as the bar); the footer drops its memory total. A node whose
  core count or memory bytes were not collected shows the percent alone, never "0 cores" or "0 B" (used
  memory that is all ZFS ARC is collected, and reads "0 B / <total>"). Root disk and swap carry their
  sizes too ("23.9 GB / 297 GB", "2.6 GB / 11.2 GB"), wherever a size was collected.
- Pods and containers (`kubernetes/pod-table.ts`, `containers/list/view-table.ts`): the peak-saturation meters
  carry the peaks their percents divide, "0.022 / 2.1 cores", "1.8 GB / 2.1 GB" for a pod with limits, the
  usage alone ("0.39 cores", "256 MB") without one; a container's memory reads "219 MB / 384 MB" (the limit,
  or the host's memory when none is set). Docker's CPU percent is not a share of a core count, so container
  CPU has no figure. Data: the kubelet sends limit SHARES, not limits, so `listPodsQuery` derives each limit
  as avg usage ÷ avg share (`k8s.pod.memory.usage` joins the scan; live it equals the summed
  `k8s.container.memory_limit` byte for byte, and `cpu.usage ÷ cpu_limit_utilization` equals
  `k8s.container.cpu_limit`); `listContainersQuery` left-joins the docker_stats `container.memory.usage.total`
  / `.limit` sums per (name, host), whose ratio equals `container.memory.percent` on all 17 live containers.
  `ListPodsResponse` / `ListContainersResponse` rows gain `memoryBytesPeak`, `memoryLimitBytes` (+ pods'
  `cpuLimitCores`) as optional keys. Both tables' lanes key on the page column like the hosts table (Peak
  saturation 328 px from 800, CPU from 944, Mem from 1088; below 800 the meters read under the name), so a
  phone now sees them. Cost (homelab, 1 h): pods 1.07 M rows / 0.17 s, containers 1.51 M rows / 0.30 s.
- Upstream review (MapleTechLabs/maple#3239), ported as filed: host detail reads the absolute figures for
  its one host (`hostAbsoluteQuery(hosts?)`; homelab 3.60 M → 3.44 M rows); disk bytes keep their own reading
  time (`bytesTime`) and are dropped when older than the percent; a pod or container limit is given only
  while it held still (pods: peak-sample ratio == window-average ratio within 1%; containers: max limit ≤
  min × 1.01), so peak ÷ limit is the peak percent and a resized limit shows usage alone (homelab: all 63
  pod and 17 container limits unchanged); `listPodsSummaryQuery` reads the list's metric set
  (`POD_LIST_METRIC_NAMES`); the meter figure is `typography`; the eval world's pod and container limits
  match its curves and detail counters. Query tests in `infra.test.ts` / `containers.test.ts` pin each.
- Whole surface (owner 2026-12-03: "a lot of places are still missing the absolute value. graphs, number
  card, etc. go through the whole surface and ensure it's all shown"), ported as filed upstream
  (MapleTechLabs/maple#3239 round 2), with CodeRabbit's second review folded in:
  - Charts: `InfraMetric` specs take an optional `absolute` (`{ unit: cores|bytes, totals }` by series, `*` for
    all); `formatSeriesValue` (`views/lib/infra-chart-units.ts`) adds "· 7.2 GB" to a share in legends and
    tooltips; the axis stays percent. Host detail: CPU states as cores of `cpuCores`, memory states as bytes of
    `memoryTotalBytes`, each mount as bytes of its size (`hostFilesystemTotalsQuery`: used + free per mount from
    one value per state per scrape, both states present, only while it held still — the homelab's
    `eternus:/home/rpw` btrfs moves and gets none; `hostInfraTimeseries` returns it as optional `totals` for the
    filesystem metric). Pods, peek, workloads: limit/request charts as cores/bytes of the divisor; nodes:
    utilization charts as cores/bytes of allocatable; containers: the memory-percent chart as bytes of the limit.
  - Cards: pod detail and peek carry "used / limit" and "used / request" under all four share cards;
    workload detail under its two average cards; container detail under "Memory vs limit". Workloads list:
    each peak meter carries cores/bytes of the one limit every pod shares (none when they differ).
  - Divisors (CodeRabbit: pair usage and share per sample): `podDivisorsQuery` groups by (key, pod, sample
    time), takes usage ÷ share within each sample and gives it only when every sample agrees within 1e-9
    (the kubelet divides one float by another). Replaces the 1% peak-vs-average rule, which CodeRabbit showed
    accepts (90,100), (100,1000), (10,12.5) as a limit of 111. Pod list, pod detail (limit and request,
    cores and bytes), workload detail and workload list (keyed name/namespace/cluster) share it. Containers:
    exact steady limit (max == min). Live (78 pods / 69 deployments, 1 h): 43 memory and 21 CPU limits, 44/43
    requests; every peak and average ÷ divisor equals its percent within 0.005; inline-values check of the
    compiled SQL: the three-sample case gives no limit, a mixed-limit workload gives none.
  - Disk bytes (CodeRabbit): from the very reading the percent comes from (`bytesTime == sampleTime`), and a
    used/free pair from two scrapes gives none (`min(sampleTime) == max(sampleTime)` per mount). Live: 20/20
    hosts keep bytes, used / total == diskPct.
  - Container bytes (CodeRabbit): the byte subquery takes the list's own filters (an image filter keeps a
    reused name's old image out).
  - Eval world: an unbounded pod's `memoryBytesPeak` is its working-set peak, not 0.
  - Share-of-limit figures are share × divisor (`formatShareOfLimit`, `kit/format.ts`), usage alone only without
    a limit: on Noovoleum a pod name reused across the prod and QA clusters (`valkey-ha-0..2`) folds into one row,
    whose usage peak came from prod and whose share and limit came from QA, and read "36 MB / 768 MB" beside 3%.
  - Review round 3 (upstream `58d6a3baa0`): pod samples key by `k8s.pod.uid` (else namespace/name); a divisor
    needs every sample with usage to carry the share; disk bytes need both states, and a tie gives the percent to
    the reading with bytes; a one-state usage scrape is no fraction (it read 100%); the host memory total is
    used ÷ used share within each scrape; the filesystem totals have their own cache revision.
  - Supabase: memory and disk cells, the degraded reason and the overview finding carry bytes of the size.
  - Still percent only, by the data: container CPU (docker's percent is not of a core count), Supabase CPU (an
    idle share; no core count), AWS CloudWatch utilization (percent only), GCP shares, the Kubernetes lens
    rail and service strip (their source rows carry shares only).
- Formatters stay the kit's: `formatCores` ("7.52", "0.4") and `formatBytes` (1024-based, labelled "GB"/"MB"
  — the kit writes no GiB), so a host table and a nodes table read on one base.
- Fixtures follow the schema: `lab/infra-fixture.ts` (one host sends no figures), `lab/worst-case-fixture.ts`.
- Tests, each red when the figure is removed: `hosts/list/view-table.scene.test.ts`,
  `hosts/detail/host-detail.scene.test.ts`, `overview/summaries.test.ts`,
  `infra-integrations/proxmox/list/proxmox.scene.test.ts` (figures; none for a node without capacity
  metrics; a real "0 B / <total>" when the used memory is all ARC), `page/infra/kit/format.test.ts`
  (absent fields give no figure),
  `query-engine/src/ch/queries/infra.test.ts` (both tables, the total, the decode incl. disk bytes). The hosts
  list test also decodes a response that lacks the figure keys, as an older API image sends, and asserts
  that a host without figures keeps the figure lane (its bars match its neighbours').
  `kubernetes/pod-table.scene.test.ts` and `containers/list/view-table.scene.test.ts`: the figures, the
  no-limit usage, no figure where none was sent, and an older API's response. The gate runs
  `src/page/infra` and the query-engine infra suite.

**Not shown:** the k8s nodes table on phones (its capacity captions sit in `lg` lanes); Proxmox guest rows keep
their bytes in the hover title (an 80 px lane); the MCP host readout and the SQL baseline `catalog.sql` stay
as before (the fork's baseline is upstream's, as for #12/#22).

**Verify after rebase:** `bun run --cwd packages/query-engine test src/ch/queries/infra.test.ts`;
`bun run --cwd apps/web test src/page/infra src/page/infra-integrations/proxmox src/lab`; `/lab/infra` at
1440, 1142, 1024, 860, 768, 640 and 390 px (no table scroll, one bar width and one percent edge at each);
live: a host row reads "N / M cores" and "X GB / Y GB" for memory and disk where the agent sends the
metrics; a host that sends none of them stays percent-only, on the same bar length.

## #31 — `/services` liveness reads the traces rollup inside the dead line

**Why:** the services page treats a service as dead once its newest sign of life is more than 24 h old, but
the liveness query still read the raw traces table for a day and the metric/usage rollups for 30 days. On the
Noovoleum prod warehouse that made the metric-catalog leg scan 2.5M rows and the raw-traces leg 13M rows even
though rows older than a day cannot change the page's state.

**Change:** fork-only `apps/web/src/native/pages/services/liveness.ts` now reads exact raw traces for the
last 20 minutes, then non-uptime trace series from `traces_aggregates_hourly` over a 25-hour window. The
rollup answer is capped at the start of the raw edge so the in-progress hour cannot claim life at the hour's
future end; `max(LastSeen)` precision is not involved because this rollup is hour-grained. Successful uptime
probes still count as life and failed probes still do not: the rollup has no probe-result attribute, so the
uptime-ok leg reads raw traces for one day. Logs and the 30-minute metric points are unchanged, while
`metric_catalog` and `service_usage` look back 25 hours rather than 30 days. The raw-SQL validator was checked
beforehand: `traces_aggregates_hourly` is an ordinary tenant table there, `$__orgFilter(a)` binds its alias,
and the table carries `OrgId`; no validator widening was needed.

**Upstream files touched:** `apps/web/src/native/pages/services/liveness.ts` and its test, inside the fork's
existing `/services` liveness patch. Not an upstream candidate: the windows are tuned to this fork's selfhost
liveness rule and warehouse shape.

**Verify after rebase:** `bun run --cwd apps/web test src/native/pages/services` and
`bun run --cwd apps/web typecheck`; after deployment, `/services` keeps the same alive/stale/dead classes
while the six-leg read stays under the raw-SQL cap.

## Noovoleum images

**Why:** the Noovoleum host `clickhouse-monitoring-prod-1` is arm64; `apps/selfhost/dev/build-images.sh` builds
amd64 only, on fxcompute. **Change:** `.github/workflows/selfhost-images.yml` (on `selfhost` since 2026-12-03; was branch `noovoleum-images`)
(no upstream file touched). `workflow_dispatch` inputs `source` (full SHA) and `flavor` (`noovoleum`). It
reproduces build-images.sh's bundles, flags and Dockerfiles per image x arch on native hosted runners
(`ubuntu-24.04` / `ubuntu-24.04-arm`), pushes by digest, then joins each pair into a manifest list:
`ghcr.io/nevrlabs/maple-selfhost:<sha8>`, `maple-ingest:<sha8>`, `maple-otel-collector-selfhost:<sha8>`,
`maple-web:<sha8>-<flavor>`. Flavor `noovoleum` = OIDC "Noovoleum SSO", lab/replay/capture off, ingest
`http://10.100.1.68:3474`; the web job fails if the bundle lacks the OIDC label/`oidc-start`/ingest URL or contains a
`192.168.` URL. Electric: the `electric` job copies upstream's pinned `ghcr.io/mapletechlabs/maple/electric:1.7.12`
digest (built by `publish-electric-image.yml`, arm64) to `ghcr.io/nevrlabs/maple/electric:1.7.12`; that
dispatch-only workflow cannot run on the fork, which registers no workflow on its default branch. The
`smoke` job pulls every image on `ubuntu-24.04-arm` and runs a trivial command.
A push to `selfhost` touching the workflow also runs it with the default source.
**Verify:** `docker buildx imagetools inspect <image>:<tag>` lists linux/amd64 + linux/arm64.
