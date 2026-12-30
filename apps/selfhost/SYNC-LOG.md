# Upstream sync log — NevrLabs/maple selfhost fork

One section per sync run, newest last. Fork line: `selfhost-homelab-*` branches carry the
selfhost patches (catalogue: `apps/selfhost/PATCHES.md`); `main` tracks upstream as a mirror.

## Charter (owner handoff 2026-11-11)

Terminus owns this fork: maintenance, upstream sync, stability, and its direction. Standing rules:
- Every change is logged: sync runs here, behavioral fork changes as numbered PATCHES.md entries.
- Daily upstream probe (T3 scheduled task); a material range starts a run, no range = no output.
- Fork `main` = pure upstream mirror (fast-forward only). Since 2026-12-03 the self-host line is ONE branch,
  `selfhost` (upstream + PATCHES); a sync run may stage on a short-lived `selfhost-up-<date>` branch and
  fast-forwards `selfhost` once gated. The images workflow and the gates trigger on `selfhost`.
- A run is complete only with green `selfhost gates` whose headSha == branch head.
- Owner gates (never self-authorized): CT130 deployment/image rollout, prod DB writes, and any
  upstream contribution — candidates are proposed to the owner first (see "Upstream contributions").

## Upstream contributions (owner approved filing 2026-11-11)

Each PR rides a clean `pr/<name>` branch off upstream/main carrying only the generic fix (no
selfhost code; #16's native-scope half stays fork-only). Before filing, `check/<name>` = PR commit +
fork-only `.github/workflows/upstream-pr-check.yml` runs format (changed files only — upstream's
own tree is not oxfmt-clean), typechecks, SQL catalog, audit/Cloudflare suites and the real-CH e2e.
When a PR merges upstream, the next sync absorbs it: drop or shrink the matching PATCHES entry.

| Patch | Upstream PR | Branch / head | Pre-check |
|---|---|---|---|
| #15 first-mount sparkline sizing | https://github.com/MapleTechLabs/maple/pull/2498 — **merged** (`8a6f7b50c`), absorbed run 5 | `pr/sparkline-first-mount-height` `5ed2676c5` | green 43048183588 |
| #17 capability-denied CF datasets | #2499 closed unmerged; [#2862](https://github.com/MapleTechLabs/maple/pull/2862) merged as `aac5c9655`, absorbed run 11 | `pr/cloudflare-capability-denied` `1656567f0` | green 43048191135 |
| #16 TRC-01 all-kind parents | pending pre-check | `pr/trc01-all-kind-parents` `b830a0cff` | first run caught a stale upstream SQL-text pin (fixed); re-check 43096320674 |
| #28 figures beside the percents | https://github.com/MapleTechLabs/maple/pull/3239 superseded by https://github.com/MapleTechLabs/maple/pull/3280 — **merged** (`8595a64e48`, "#3239 + review fixes"), absorbed run 22; the fork's parallel take on the review round (`b88b649ed4`) replaced by upstream's | `pr/infra-absolute-figures` `644e1c57b5` | pre-check 47075892860 / 47087627021 / 47098467886; the Effect UI port's own MacBook gate (see run 21) |
| #33/#35 PlanetScale absolute storage + workload metrics; pollers lanes in the selfhost scheduler | https://github.com/MapleTechLabs/maple/pull/3356 — open | `pr/planetscale-absolute-metrics` `fca70b69c7` (5 commits; fork line tracks; commit 5 = instance size: SKU->vCPU/RAM gauges from list_cluster_size_skus, timeseries fields, Instance line + CPU tooltip denominator) | pre-check 48486539899 pending; deployed Noovoleum through #196 (`63473e7b12`, commits 1-4) |
| #30 services liveness partition pruning + ingest async-insert latency | not filed — selfhost-only page/deployment tuning, not an upstream candidate | `selfhost-perf-20261208` | MacBook targeted web vitest + typecheck for this change, not the upstream pre-check |
| #32 pod inventory whole-hour rollup reads | not filed — selfhost-only hour-grain performance trade-off, not an upstream candidate | `prod-api-perf-20261208` | MacBook query-engine/API typechecks + targeted tests for this change, not the upstream pre-check |
| #31 services liveness inside the dead line | not filed — selfhost-only page/warehouse tuning, not an upstream candidate | `prod-web-liveness2-20261208` | MacBook targeted web services tests + typecheck for this change, not the upstream pre-check |
| PR #51 investigation pass fence (no PATCHES entry: the fix is generic): an autonomous pass's writes are fenced on the pass it was reserved for, a swept pass's report is refused by name instead of landing on its replacement, the anomaly badge settlement locks the rows it settles | **proposed 2026-12-14, declined by the owner for now ("Do not upstream now")**; it stays a fork change, catalogued as PATCHES #38 since run 25 — upstream `apply-diagnosis.ts` guards a report on `status` only while `autonomousTurns` already increments on every restart (`InvestigationService.ts:623/684` at `afb501156296`), so a late report lands on the new run | would be `pr/investigation-pass-fence` off `upstream/main` `afb501156296`: `0f3e9e33ff`, `0f7e6a536b`, `1d73b9eac8`, `3afcae9841`, `0a9c4825c1`, `2ae5396ee1`, `054b8a9c1d`, `1bc594f770`, `48aab4b08c`, `694fd0876f` plus the `apps/ai` hunks of `4a54a57695`/`f3c4393458`; dry cherry-pick onto `afb501156296`: `0f3e9e33ff` clean, first conflict at `0f7e6a536b` in `InvestigationStarter.ts` (one file). Fork-only, not candidates: all of `apps/selfhost/src/**` and the chat-sessions ownership check (upstream already enforces tenancy there) | not started |

## Run 1 — 2026-11-11 — upstream e231894bc → current upstream/main

Status: **COMPLETE — merged, gated, pushed.** Branch `selfhost-homelab-up-20261111` head `89c63d733`.
NOT deployed: CT130 still runs images `up-fd23f5f0` (deployment is a separate owner gate).

- Driver: dedicated Maple thread (T3 project `NEVR - Maple`), first run of the standing
  monitor-and-sync job.
- Frozen at run start:
  - fork main `d2b1413ea5` (pure mirror, 0 ahead / 404 behind upstream)
  - deployed selfhost line `selfhost-homelab-up-20261108` tip `fd23f5f06` (merge of upstream
    `e231894bc6`; PATCHES #1–#17; deployed on CT130 2026-11-09 as images `up-fd23f5f0`)
  - upstream/main `1e96be8a1b` ("feat(web): rename Code review to Review & CI (#2481)")
- Incoming range: 98 upstream commits, 5011 files, heavy in apps/web, packages/views,
  packages/backend, packages/domain. Upstream also touched `apps/selfhost` (46 files).
- Phases:
  1. [x] Evidence: topology, catalogue, PR count, builder capacity
  2. [x] Mirror: fork `main` fast-forwarded `d2b1413ea5` → `1e96be8a1b`, pushed
  3. [x] Candidate branch `selfhost-homelab-up-20261111` from `fd23f5f06`, merge commit `374d54caf`
        (parents `fd23f5f06` + `1e96be8a1`); 24 conflicted files resolved, zero markers left
  4. [x] Conflict resolution against PATCHES #1–#17 — see the 2026-11-11 section in PATCHES.md
        (setup-audit engine move ported: #16/#17 re-applied on the new engine; #1/#2/#3/#5/#13/#14
        adapted to upstream refactors; SQL baseline hand-combined, to be verified by catalog test)
  5. [x] Gates — builder circuit went down mid-run; completed on **GitHub Actions** instead
        (fork workflow `selfhost gates`, branch-scoped, green run
        https://github.com/NevrLabs/maple/actions/runs/42979319461 at `fd75cb685`):
        install, effect-sdk build, typechecks ×6 (domain, query-engine,
        query-engine-integrations, backend, views, web), suites: query-engine-integrations
        full (SQL catalog incl. the hand-merged baseline ✓), backend setup-audit ✓,
        backend warehouse driver ✓ (incl. the fork's CH e2e file, import-only fixes),
        web merge surfaces ✓ (71 files; alerts/sign-in/services/settings/shell/route/platform).
        Fix-ups the gates caught, all committed: uptime `.pipe(` close, native-span helper
        typing (narrow structural input), LOG-02 native pass detail, CFG-INTEG-02 test notes
        on upstream's grouped format, viewer-gate restored to upstream's branch shape
        (members keep the header action; only fork viewers hidden), sign-in rebuilt from
        upstream + 3-way oidc delta (upstream's "Couldn't reach the server" copy), stale
        `@maple/domain/primitives` + `./clickhouse-e2e-support` imports in the fork's CH e2e.
  6. [x] Push: mirror `main` → `1e96be8a1b`; candidate branch → `89c63d733` (regenerated
        bun.lock committed from the green run's artifact — matches the tree the gates ran).
  7. [x] Report — delivered in-thread; deployment left as an explicit owner decision.
- Known cosmetic debt (post-gates): UptimeMonitorsService.ts record block carries one-level
  shallower indentation than upstream's surrounding code (merge-resolution artifact, compiles).
- Out of scope this run (separate owner gates): image builds, CT130 deployment, pod-memory
  and noovoleum-images branch rebases.

## Run 2 — 2026-11-11 — upstream 1e96be8a1b → 5d9f5cff8

Status: **COMPLETE — merged, gated, pushed.** Branch `selfhost-homelab-up-20261111-2` head
includes merge `e0c32562c` (parents `9feca3e9` + `5d9f5cff8`). NOT deployed: CT130 still runs
images `up-fd23f5f0`; run 1's deployment remains the pending owner decision and run 2 is a
superset of run 1 (it contains run 1's tip as a parent).

- Driver: standing monitor handoff, first-action probe `fd23f5f06..upstream/main` = 105, of
  which 98 were already merged in run 1 → material new range = 7 commits since `1e96be8a1b`.
- Frozen at run start: fork main `1e96be8a1b` (mirror), run-1 branch tip `9feca3e9`,
  upstream/main `5d9f5cff8`, deployed line `fd23f5f06` (untouched).
- Incoming range: 7 commits, 154 files (+982/−516): security findings tabs on Overview
  (#2487), cancellation-review report page (#2486), lockfile fixture hygiene (#2485),
  members confirm-strip wrap (#2484), UI contrast tokens (#2483), landing docs (#2480/#2482).
- Mirror: origin `main` fast-forwarded `1e96be8a1b` → `5d9f5cff8`, pushed.
- Merge `e0c32562c`: clean auto-merge, zero conflicts. Post-merge patch-survival checks on the
  three fork-overlap surfaces: `route/search.ts` keeps `oidc_error` + `dead` beside upstream's
  `SecurityFindingStatusTab`; `lab/registry.ts` keeps `/lab/bench/ui-lag` beside upstream's new
  `/lab/members`; alerts hub viewer gate (#5) intact — upstream's only hub delta is a contrast
  class in `view-empty.ts`; `settings/members/view.ts` confirm-strip fix landed. No
  `package.json` changes upstream; none of the PATCHES #1–#17 upstream files touched.
- Gates — GitHub Actions fork workflow `selfhost gates`, green run
  https://github.com/NevrLabs/maple/actions/runs/43023839314 at `e0c32562c` (dispatch headSha
  verified == branch head both at queue time and on the completed run).
- bun.lock: artifact from the green run byte-identical to the committed lock (no dependency
  graph change) — no lock commit this run.
- Deployment: out of scope (owner gate). If the owner deploys, run 2 supersedes run 1 as the
  candidate; pre-cutover baseline/rollback procedures unchanged.

## Run 3 — 2026-11-12 — upstream 5d9f5cff8 → 4a0ddd7d3

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261112`,
gated head `6a7e73227` (merge `0d404a596`, parents `eb9a870d5` + `4a0ddd7d3`). Gates ran on the
MacBook (owner-directed while Actions is blocked), not on Actions. NOT deployed.

- Frozen at run start: fork main `5d9f5cff8` (mirror), run-2 tip `a7390dd5d`, upstream/main
  `4a0ddd7d3`, deployed line `fd23f5f06` (untouched).
- Incoming range: 20 commits, 606 files (+132k/−2.2k): cloud cost module (cost_daily, AWS Cost
  Explorer adapter, `/cost` page), Vercel + AI Gateway integration, status-page incident dialogs /
  RSS / custom domains / internal visibility, hex-tile service map, Security Center role gate,
  uptime "no recent check ≠ up", alert preview read scopes. package.json changes:
  `apps/status`, `packages/domain` (bun.lock regenerates in the gate).
- Mirror: origin `main` fast-forwarded `5d9f5cff8` → `4a0ddd7d3`, pushed.
- Merge `0d404a596`: 12 conflicts, all resolved hunk-by-hunk (no whole-file side picks):
  - #3 Proxmox registration beside upstream's new Vercel provider: `infra-surfaces.ts`
    (INTEGRATION_IDS + PENDING both), `nav.ts`, `route/{app-route,routers,search}.ts`,
    `view.lazy.test.ts` — both entries kept; routers' Proxmox pipe close restored.
  - #11 informational tier: upstream centralised the banner in `pageStatus` (web derive, now also
    feeding the new `statusChanges` preview) and moved `overallStatus` to
    `StatusPagePublicSnapshot`. The informational filter moved INTO `pageStatus` and the new
    `overallStatus` signature, so editor badge, page-list summary and the incident-dialog change
    preview all exclude informational groups; `select.ts` keeps `rowStatus` on the public type.
  - #11 fork test blocks (`domain/status-page.test.ts`, `status-page/render.test.ts`) rebuilt from
    upstream + the fork delta (upstream appended custom-domain / branding / link-preview / times
    suites at the same EOF).
  - Survival sweep: every fork-added line on the 35 overlap files is present post-merge except
    the three #11 filter lines, which now live in the shared functions above (verified by
    reading). Auto-merged overlaps checked by token: `oidc_error`/`dead` search params,
    `ui-lag` lab entry, liveness, uptime tier, setup-audit native/unavailable helpers, format cache.
- Gates workflow amended (`6f0746814`): adds `packages/status-page` typecheck, a #11 status-tier
  suite (domain status-page, status-page package, backend uptime alerts + status-pages) and the
  web `status-pages` + `view.lazy` surfaces.
- Initial blocker (superseded by the MacBook gate below):
  - GitHub Actions: `gh workflow run 'selfhost gates' --ref selfhost-homelab-up-20261112` →
    `HTTP 422: Actions has been disabled for this repository`, while
    `GET /repos/NevrLabs/maple/actions/permissions` reports `enabled:true` and the workflow is
    `active`. Every run on the owner's account has been stuck `queued` since 2026-11-11T20:29Z
    (fork #16 pre-check 43096320674; IEatCodeDaily/hermes-agent runs from 01:40Z) — an
    account-level Actions restriction (billing/spending limit or flag), not a repo setting.
  - Alternate route fxbuilder (dumbpipe circuit): `ssh fxbuilder` → `timed out` (2 probes,
    02:0xZ). Local build on Eternus refused by policy.
- Gates — MacBook (`macbook`, Darwin arm64, bun 1.4.4, node v22.23.4 vs mise-pinned 24.18.0),
  script mirroring `.github/workflows/gates.yml` step-for-step, fresh clone of the pushed branch,
  ledger `~/ci/maple-gates/<sha>/ledger` asserting checked-out HEAD == expected SHA:
  - attempt 1 `2cee3eeaf`: typechecks ×7 green; `packages/status-page` red — upstream's new
    `uptime.test.ts` (uptime.json feed) pinned upstream's uptime math; #11 counts every failed
    check, so the degraded day reads 99.7916 and the window 99.2361 (fixture: 3/1440 + 30 down of
    4320). Expectation updated (`741b09ca2`), same precedent as the domain 99.5→99 pin.
  - attempt 2 `741b09ca2`: backend #13 tier tests red — `ReferenceError: AlertsService is not
    defined`: upstream's test refactor replaced the `AlertsService` import with the
    `alertServices` facade; the two fork tests now use it (`6a7e73227`).
  - attempt 3 `6a7e73227`: **all green**, `DONE 6a7e73227`. install, effect-sdk build,
    typechecks (domain, status-page, query-engine, query-engine-integrations, backend, views,
    web), suites: qe-integrations 508/508, backend org 415/415, backend warehouse 169 passed /
    515 skipped (real-CH e2e, env-gated as on Actions), domain status-page 45/45, status-page
    85/85, backend uptime alerts + status-pages 140/140, web merge surfaces 937/937 (81 files).
- bun.lock: lock regenerated by the green run byte-identical to the committed merged lock — no
  lock commit.
- Actions remains blocked at account level (`HTTP 422 Actions has been disabled`); the next run
  can gate on the MacBook again or on Actions once it dispatches.

## Run 4 — 2026-11-13 — upstream 4a0ddd7d3 → 55baa2595

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261113`,
gated head = merge `3573605e7` (parents `9eb101a4c` run-3 tip + `55baa2595`). NOT deployed.

- Frozen at run start: fork main `4a0ddd7d3`, run-3 tip `9eb101a4c`, upstream/main `55baa2595`.
- Incoming range: 25 commits, 204 files (+53.8k/−0.9k): Cost page filters/sources/OpenRouter,
  ingest log batches on self-managed ClickHouse 25.x (#2500), clickhouse-http invalid UTF-8 →
  U+FFFD (#2511), AWS connection card + read-only role pin, billing AI credits, browser-session
  error noise, effect-sdk export-outage log, Home log-volume read split. No package.json changes.
- Mirror: origin `main` fast-forwarded `4a0ddd7d3` → `55baa2595`, pushed.
- Merge `3573605e7`: auto-merged, 0 conflicts. Overlap with the fork delta = 7 web files
  (`lab/registry.ts`, `page/registry.ts`, `route/{app-route,routers,search}.ts`, `update.ts`,
  `view.lazy.test.ts`); every fork-added line on them is present post-merge (line sweep).
- Gates: `gh workflow run` → `HTTP 422 Actions has been disabled` (unchanged). MacBook
  `scripts/mac-gates.sh` (== gates.yml steps), ledger `~/ci/maple-gates/3573605e7…/ledger`,
  head asserted == `3573605e7`: **all green**, `DONE 3573605e7`. Typechecks ×7 green; suites:
  qe-integrations 508/508, backend org 415/415, backend warehouse 169 passed / 515 skipped,
  domain status-page 45/45, status-page 85/85, backend uptime alerts + status-pages 140/140,
  web merge surfaces 944/944.
- bun.lock: regenerated lock byte-identical to the committed one (sha256 `9eb3e99e…`) — no
  lock commit.

## Run 5 — 2026-11-14 — upstream 55baa2595 → cf227e825

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261114`,
gated head = merge `35695db00` (parents `b2448b871` #18 Atlas tip + `cf227e825`). NOT deployed.

- Frozen at run start: fork main `55baa2595`, selfhost tip `b2448b871` (run-4 docs + PATCHES #18),
  upstream/main `cf227e825`.
- Incoming range: 44 commits, 745 files (+115.9k/−3.9k): analyst role (policy, auth, MCP/chat, shell,
  members, Overview), Security hub audit trail + detections, cost sources (GitHub, Vercel, Cloudflare,
  PlanetScale, Anthropic, OpenAI), Geist UI refresh + chart chrome/zoom, ingest per-request cost bounds,
  scoped-key/role hardening, db migration-branch join, #2498 (our #15). package.json changes in cli,
  alchemy-maple, browser, domain, effect-sdk, views (version bumps).
- Mirror: origin `main` fast-forwarded `55baa2595` → `cf227e825`, pushed, read back.
- Merge `35695db00`: 2 conflicts, both resolved by hand:
  - `apps/web/src/page/alerts/hub/view.ts` `headerActions`: upstream's analyst gate (`audience ===
    "analyst"` → no actions on any tab) first, then #5's `isViewerSession()` gate on inbox/rules kept.
  - `packages/views/src/charts/chart-mounts.ts`: upstream side taken — #15's sizing half merged upstream
    as #2498 (identical logic, upstream formatting); file now == upstream. PATCHES #15 shrunk.
- Survival sweep (`55baa2595` → `b2448b871`): 25 overlap files; only MISSING lines are the two #15
  chart-mounts lines above (superseded by #2498). #18 Atlas registrations, #14 liveness, #13 tier,
  #1 SQL baseline, format.ts cache all present.
- Gates: `gh workflow run` → `HTTP 422 Actions has been disabled` (unchanged). MacBook
  `scripts/mac-gates.sh`, ledger `~/ci/maple-gates/35695db00…/ledger`, head asserted == `35695db00`:
  **all green**, `DONE 35695db00`. Typechecks ×7 green; suites: qe-integrations 507/507, backend org
  415/415, backend warehouse 169 passed / 515 skipped, domain status-page 45/45, status-page 85/85,
  backend uptime alerts + status-pages 140/140, web merge surfaces 971/971.
- bun.lock: regenerated lock byte-identical to the committed merged lock (sha256 `ffc56d7e…`) — no
  lock commit.
- Note: upstream's new `analyst` role overlaps conceptually with #5's selfhost `viewer`; both gates
  coexist. Candidate for later: map viewer onto analyst and drop the fork gate.

## Run 6 — 2026-11-15 — upstream cf227e825 → acddf136e

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261115`,
gated head = merge `584f0e805` (parents `4c877db8b` run-5 tip + `acddf136e`). NOT deployed.

- Frozen at run start: fork main `cf227e825`, selfhost tip `4c877db8b` (run-5 docs),
  upstream/main `acddf136e`.
- Incoming range: 40 commits, 595 files (+99.1k/−11.4k): integrations provider modules + shared
  vendor HTTP kit / poller blocks (Cloudflare, PlanetScale, Vercel, Railway, Supabase, GCP, GitHub,
  Linear, Search Console), deployment-secret catalog, backend runtime secrets as services, Product
  analytics page (events/funnels/paths), sources list grouped by health, loading skeletons, sidebar
  sub-rows, alerting org-scoped warehouse reads (flagged), deps (effect 4.1.4, alchemy beta.87,
  oxlint 1.93, oxfmt 0.78), landing/docs design.
- Mirror: origin `main` fast-forwarded `cf227e825` → `acddf136e`, pushed, read back.
- Merge `584f0e805`: auto-merged, 0 conflicts, no markers; no fork-touched file deleted/renamed
  upstream. Survival sweep (`cf227e825` → `4c877db8b`): 15 overlap files (web route/registry/nav/
  main/update/view-table/view.lazy.test, bun.lock, CloudflareAnalyticsService.test, setup-audit.test,
  WarehouseQueryService{,.test}) — zero MISSING fork lines.
- Gates: `gh workflow run` → `HTTP 422 Actions has been disabled` (unchanged). MacBook
  `scripts/mac-gates.sh` (step list re-checked == gates.yml), ledger `~/ci/maple-gates/584f0e805…/ledger`,
  head asserted == `584f0e805`: **all green**, `DONE 584f0e805`. Typechecks ×7 green; suites:
  qe-integrations 507/507, backend org 419/419, backend warehouse 174 passed / 515 skipped,
  domain status-page 45/45, status-page 85/85, backend uptime alerts + status-pages 140/140,
  web merge surfaces 974/974.
- bun.lock: regenerated lock byte-identical to the committed merged lock (sha256 `086fa50c…`) — no
  lock commit.

## Run 7 — 2026-11-16 — upstream acddf136e → 64d696235

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261116`,
gated head = merge `6867394c1` (parents `5b3305aa4` run-6 tip + `64d696235`). NOT deployed.

- Frozen at run start: fork main `acddf136e`, selfhost tip `5b3305aa4` (run-6 docs),
  upstream/main `64d696235`.
- Incoming range: 37 commits, 625 files (+226.2k/−10.6k): OTLP profiles end to end (warehouse table,
  ingest on every gateway, effect-sdk CPU profiling, flame chart + span Profile tab, Maple Local),
  Prometheus remote write ingest, org-scoped Tinybird tokens for tenant reads, profile billing,
  integration feature switches, cost budgets as managed alert rules + budgets pages, histogram
  percentiles, saved explorer views, deploy judgement/drawer on the service page (Releases pages
  retired), verified domains in Settings, aws_metrics_hourly rollup, audit names for Maple agents.
- Mirror: origin `main` fast-forwarded `acddf136e` → `64d696235`, pushed, read back.
- Merge `6867394c1` (in a separate worktree; the main checkout's uncommitted postgres-integration
  work left untouched): 4 conflicts, all additive tab-union arms in `apps/web/src/page/settings/`
  — upstream's new `Domains` tab beside #5's `SelfhostMembers`: `model.ts` (union arm), `nav.ts`
  (#5 members OIDC visibility kept; upstream's admin-only `domains` rule added), `update.ts`
  (tab map + revisit case), `view.ts` (description case). Both sides kept in each.
- Survival sweep (`acddf136e` → `5b3305aa4`): 24 overlap files — zero MISSING fork lines.
- Gates: `gh workflow run` → `HTTP 422 Actions has been disabled` (unchanged). MacBook
  `scripts/mac-gates.sh` (step list re-checked == gates.yml), ledger `~/ci/maple-gates/6867394c1…/ledger`,
  head asserted == `6867394c1`: **all green**, `DONE 6867394c1`. Typechecks ×7 green; suites:
  qe-integrations 512/512, backend org 423/423, backend warehouse 177 passed / 523 skipped,
  domain status-page 45/45, status-page 85/85, backend uptime alerts + status-pages 140/140,
  web merge surfaces 989/989.
- bun.lock: regenerated lock byte-identical to the committed merged lock (sha256 `086fa50c…`) — no
  lock commit.

## Run 8 — 2026-11-17 — upstream 64d696235 → c081ca2cd

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261117`,
gated head = merge `f96b904b2` (parents `eb70d1320` run-7 tip + `c081ca2cd`). NOT deployed.

- Frozen at run start: fork main `64d696235`, selfhost tip `eb70d1320` (run-7 docs),
  upstream/main `c081ca2cd`.
- Incoming range: 50 commits, 554 files (+174.6k/−4.9k): SSO (SAML/OIDC) + SCIM add-ons and settings
  tab, status-page editor redesign (Live page / Incidents / Maintenance / Settings, statusPages org flag
  again), HTTPS certificate-expiry warnings on uptime monitors, AWS security findings + CloudTrail into
  the audit log, profile_hotspots MCP tool, quieter anomaly detection, expected-4xx/vendor-refusal noise
  cuts across api/cli/integrations/scraper, OpenRouter BYOK provider order, actions bumps, landing.
- Mirror: origin `main` fast-forwarded `64d696235` → `c081ca2cd`, pushed, read back.
- Merge `f96b904b2` (separate worktree; main checkout's uncommitted postgres-integration work untouched):
  4 conflicts, resolved by hand:
  - `apps/web/src/page/settings/nav.ts`: #5 members OIDC visibility kept beside upstream's new `sso` rule.
  - `apps/web/src/page/status-pages/shared/derive.ts`: upstream's `statusReason` taken with the #11 banner
    doc; a down informational monitor's `degraded` counts as the monitor's own status (new test in
    `derive.test.ts`).
  - `packages/backend/src/services/alerts/AlertsService.uptime.test.ts`: #11/#13 tier tests and upstream's
    certificate tests both kept.
  - `packages/status-page/src/page.ts`: #11 divider moved into upstream's `flatMap`/`onlyId` panel (full
    panel only); core-only "Affected" filter moved into upstream's `renderPageHero`. PATCHES #11 updated.
- Survival sweep (`64d696235` → `eb70d1320`): 25 overlap files; the only MISSING lines are the four
  `page.ts` lines above, re-expressed inside upstream's restructure (render.test tier cases green).
- Gates: `gh workflow run` → `HTTP 422 Actions has been disabled` (unchanged). MacBook
  `scripts/mac-gates.sh` (step list re-checked == gates.yml), ledger `~/ci/maple-gates/f96b904b2…/ledger`,
  head asserted == `f96b904b2`: **all green**, `DONE f96b904b2`. Typechecks ×7 green; suites:
  qe-integrations 512/512, backend org 449 passed / 1 skipped, backend warehouse 177 passed / 523 skipped,
  domain status-page 45/45, status-page 85/85, backend uptime alerts + status-pages 146/146,
  web merge surfaces 1042/1042.
- bun.lock: regenerated lock byte-identical to the committed merged lock (sha256 `144a6ac6…`) — no
  lock commit.

## Decision of record — 2026-11-17T12:17Z — FORK DEPLOY: APPROVED

Owner (Raisal) go for deploying the selfhost fork to CT130: given orally in the Maple cutover thread
2026-11-15/16 ("already said go"), reconfirmed 2026-11-17 via the chief-of-staff thread, recorded in
writing in the Maple sync thread 2026-11-17T12:17Z. This entry is the durable record.

- Scope: Run 8 (`selfhost-homelab-up-20261117` @ `94c2913af`, merge `f96b904b2`, gates green) — it
  contains Runs 2–7, so one image set built from it replaces CT130's `up-fd23f5f0`. No Run 5/6 image
  set exists on CT130, talos or the MacBook (checked 2026-11-17T12:17Z); images get built from Run 8.
- Covers: image build + transfer, PG and ClickHouse migrations on the live databases (28 new drizzle
  migrations, 9 new CH migration files since `fd23f5f06`), bounded service recreate, per the
  `~/deploy/maple/BRIEF-upstream-DEPLOY.md` order (backup, PBS snapshot, restore rehearsal first).
- Not covered (still separate): destructive DB restore/rollback; Telegram; upstream PRs.

## Run 9 — 2026-11-18 — upstream c081ca2cd → 019e4d9d1

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261118`,
merge `05c47b54c` (parents `69c36f75e` run-8 tip + `019e4d9d1`), gated head `4c187d1e2` (merge + gates
extension). NOT deployed (the run-8 deploy approval covers run 8 only).

- Frozen at run start: fork main `c081ca2cd`, selfhost tip `69c36f75e` (run-8 decision of record),
  upstream/main `019e4d9d1`.
- Incoming range: 49 commits, 629 files (+104.7k/−7.0k): status-page editor (click-to-edit preview,
  logo/favicon uploads, custom colours, list cards with components/uptime/maintenance, custom-domain TXT
  proof, password bounds, prd status domain), multi-step API uptime checks + request-body sealing, AWS
  security findings via EventBridge + Cloud findings tab, permission-gated controls shown disabled,
  engineer policy grants, PR-review auto-approval (admin setting), SSO connection cleanup, API key
  lifetime bounds, settings tabs as paths, Cloud cost open to every org, db migration ordering fixes.
- Mirror: origin `main` fast-forwarded `c081ca2cd` → `019e4d9d1`, pushed, read back.
- Merge `05c47b54c` (separate worktree; main checkout's uncommitted postgres-integration work untouched):
  5 conflicts, resolved by hand:
  - `apps/scraper/src/UptimeSpans.ts` (#8): fork target-span structure kept; check spans now use upstream's
    `toOtlpSpans` (multi-step child spans). Auto-merge had duplicated `OtlpSpan.parentSpanId`; dropped.
  - `apps/web/src/page/alerts/hub/view.ts` (#5): upstream removed the `canManageAlerts` early return
    (non-managers get disabled controls with a denial tooltip); the viewer early return moved above the
    tab switch so a viewer still sees no create action on any tab. PATCHES #5 updated.
  - `apps/web/src/page/status-pages/shared/derive.ts` + `derive.test.ts` (#11): both import sets kept;
    upstream's `summarizePage` now reads the public snapshot (`overallStatus` already excludes
    informational groups), so the #11 banner test was re-expressed on snapshot fixtures.
  - `packages/status-page/src/page.ts` (#11): tier-head kept beside upstream's group `previewIdAttr`.
- Survival sweep (`c081ca2cd` → `69c36f75e`): 26 overlap files; MISSING lines are only the re-expressed
  ones above (`group.map(toOtlpSpan)` → `Arr.flatMap(group, toOtlpSpans)`, the moved #5 comment, the old
  monitor-based #11 summary test).
- Gates extended: the scraper conflict surface was ungated, so `gates.yml` (commit `4c187d1e2`) and
  `scripts/mac-gates.sh` add `apps/scraper` typecheck + `UptimeSpans`/`UptimeTargetSpans` suites.
- Gates: `gh workflow run` → `HTTP 422 Actions has been disabled` (unchanged). MacBook
  `scripts/mac-gates.sh`, ledger `~/ci/maple-gates/4c187d1e2…/ledger`, head asserted == `4c187d1e2`:
  **all green**, `DONE 4c187d1e2`. Typechecks ×8 green; suites: qe-integrations 512/512, backend org
  459 passed / 1 skipped, backend warehouse 177 passed / 523 skipped, domain status-page 48/48,
  status-page 96/96, backend uptime alerts + status-pages 159/159, scraper spans 14/14, web merge
  surfaces 1102/1102.
- bun.lock: regenerated lock byte-identical to the committed merged lock (sha256 `144a6ac6…`) — no
  lock commit.

## Image build — 2026-11-18 — Run 8 deploy prep (MacBook, colima)

Owner decision 2026-11-18: Docker Desktop on the MacBook is replaced by colima (pure CLI, OSS). colima 0.10.3,
VZ + Rosetta, 6 CPU / 8 GiB / 60 GiB, docker context `colima`; Desktop state not migrated, Desktop left
installed-but-unused. The CLI config no longer depends on Docker.app (desktop creds helper dropped, brew
plugins dir, Desktop plugin links moved to `~/.docker/pre-colima-20261118T022646Z/`).

Building the approved Run 8 image set from `94c2913af` failed: no run since run 2 produced a deployable tree.
Fixed on `selfhost-homelab-up-20261117` (cherry-picked onto `-20261118`):
- `99e51583c` `apps/selfhost/src/ports.ts` imported `@maple/backend/platform/chat-sessions-fake`, moved to
  `testing/` by upstream #2472 (run 2 range). Typecheck never covered `apps/selfhost`, so the gates missed it;
  `build-images.sh bundles` (docker-free) is now a gate step in `gates.yml` + `mac-gates.sh`.
- `6eab0b523` upstream #2446 deleted `apps/web/nginx.conf`; the deployed `fd23f5f06` copy is kept
  byte-identical at `apps/selfhost/compose/web-nginx.conf`.
- `08c27d73a` upstream #2726 lifted the exporter go.mod to otel v1.47 (otel/log v1.x); collector v0.151's
  otelzap v0.18 / sdk/log v0.19 do not compile against it. `build-images.sh` pins the otel family to the
  deployed v1.45 set (otel/log v0.19.0) via ocb replaces; exporter unit tests pass under the pins.
- Gates green at `08c27d73a` (run 8 line) and `684150c74` (run 9 line), ledgers `~/ci/maple-gates/<sha>/`.
- Images `up-08c27d73` (linux/amd64, MacBook colima, ledger `~/ci/maple-images/up-08c27d73/ledger`):
  maple-selfhost `sha256:26ed9f8d…`, maple-web `sha256:cfdffe12…`, maple-otel-collector `sha256:a28f2e24…`,
  maple-ingest `sha256:ce77f75f…`. The deploy approval names `94c2913af`; these images are `94c2913af` +
  the three build fixes above (no runtime-behaviour change beyond making the bundle resolve).
- NOT deployed. Pre-deploy Setup Health 39/5 differs from the approved 37/7 baseline (STAT-02 new;
  NAME-03, CFG-NOTIF-01, STAT-04 cleared) — the runbook requires baseline reconciliation before cutover.

## Run 10 — 2026-11-19 — upstream 019e4d9d1 → 486316866

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261119`,
merge `fc7408ba2` (parents `ba2c15a12` run-9/image-prep tip + `486316866`), gated head `593f61000`
(merge + #2828 session-key adaptation). NOT deployed.

- Frozen at run start: fork main `019e4d9d1`, selfhost tip `ba2c15a12` (newest gated line, carries the
  three image-path fixes), upstream/main `486316866`.
- Incoming range: 53 commits, 905 files (+167.0k/−4.6k): PromQL (parser/evaluator on the metric tables,
  Prometheus-compatible API, MCP tool, dashboard widget source, Grafana dashboard import), destination-bound
  v3 secret envelopes (ClickHouse/scrape/data-source/uptime; v2 refused for those slots), self-hosted login
  rate limit + strong root password + HKDF session key (#2828), raw SQL read-only on ClickHouse
  (`readonly=1` with a `readonly=2` profile fallback), status-page slugs per org (`/s/<org key>/<slug>`),
  Alchemy StatusPage/UptimeMonitor, GCP cost source, feature requests, org deletion service, GitHub org audit,
  ingest gateway hardening, landing.
- Mirror: origin `main` fast-forwarded `019e4d9d1` → `486316866`, pushed, read back.
- Merge `fc7408ba2` (separate worktree; main checkout's uncommitted postgres-integration work untouched):
  2 conflicts, resolved by hand:
  - `packages/backend/src/services/warehouse/WarehouseQueryService.ts` (#1): upstream's import list + `Config`
    (fork write-route env); upstream's new read-only `sql` (Ref-cached `readonly=1`) kept inside the fork's
    `Effect.flatMap(HttpClient…)` wrapper, with the #1 `insert` (`kind=clickhouse` → JSONEachRow) and
    `insertJsonEachRow` helper in place of upstream's always-fail insert.
  - `packages/domain/src/status-page.test.ts` (#11): fork `informational tier` suite and upstream's new
    `slugFromName` suite both kept (adjacent EOF insertions).
- Survival sweep (`019e4d9d1` → `ba2c15a12`): 15 overlap files; only MISSING line is the old single-line
  `effect` import in WarehouseQueryService (re-expressed as upstream's multi-line list + `Config`).
- Post-merge adaptation `593f61000` (not a text conflict): upstream #2828 signs self-hosted sessions with an
  HKDF-SHA256 key (`MAPLE_SESSION_SIGNING_SECRET` salted with the root password, else the password alone).
  The fork's OIDC mint/gate (#4/#5) signed with the raw root password, so every OIDC session would have
  401'd at the API. `session.ts` `sessionKey(env)` derives the same key; `api.ts`/`electric-sync.ts` use it;
  compose passes the optional secret; new `session.test.ts` resolves fork-minted tokens through upstream's
  `makeResolveTenant` with and without the secret. Deploy note: CT130's root password must be ≥16 chars and
  not a placeholder or the api refuses to start (upstream `rootPasswordProblem`); old sessions are invalidated
  by the key change (one re-login).
- Gates extended: `bun test apps/selfhost/src` (the selfhost server's own suites were ungated) in `gates.yml`
  and `scripts/mac-gates.sh`.
- Gates: `gh workflow run` → `HTTP 422 Actions has been disabled` (unchanged). MacBook
  `scripts/mac-gates.sh`, ledger `~/ci/maple-gates/593f61000…/ledger`, head asserted == `593f61000`:
  **all green**, `DONE 593f61000`. Bundles ✓, typechecks ×8 green; suites: qe-integrations 512/512, backend
  org 464 passed / 1 skipped, backend warehouse 182 passed / 524 skipped, domain status-page 50/50,
  status-page 96/96, backend uptime alerts + status-pages 162/162, scraper spans 14/14, selfhost 69/69,
  web merge surfaces 1115/1115.
- bun.lock: regenerated lock byte-identical to the committed merged lock (sha256 `f1717f21…`) — no lock commit.

## Deploy — 2026-11-19T06:54Z — Run 10 on CT130 (owner go, Maple sync thread)

CT130 runs `up-593f6100` (= `selfhost-homelab-up-20261119` @ `593f61000`) on all 8 Maple services, replacing
`up-fd23f5f0`. Built on the MacBook (colima, linux/amd64), streamed to CT130, image IDs verified.
- Pre-cutover: PBS `vzdump 130`; ClickHouse `maple/pre-run10-593f6100-20261119-0632` (3.65 GiB, after the SeaweedFS S3
  gateway recovered; seaweedfs-01 memory 1→2 GiB); writers stopped, quiesced pg_dump. PG migrations 176→212, CH 60–68.
- Upgrade trap, fixed: upstream reads only v2/v3 secret envelopes since #2458, and the reseal pass that rewrote pre-v2
  values lived only in the releases between #2456 and #2458, which this deployment skipped (fd23f5f06 → run 10).
  Five pre-v2 values (Discord destinations, one OAuth pair, the org ingest key) stopped opening: uptime target list 503,
  Discord deliveries failing. Resealed once in one transaction (legacy open with the master key → v2 seal, round-trip
  checked, dry run first). **Any other deployment upgrading across #2458 needs the same step** (the Noovoleum Maple runs
  fd23f5f06 too).
- Setup Health 37/9: RES-02/04/05 now fail because upstream #2429 judges them per service; NAME-03 cleared (upstream
  excludes Maple-written `maple_ai.*`). Owner baseline reconciliation pending.

## Fix — 2026-11-19T07:11Z — alerting `2-59/5` cron never fired self-hosted (PATCHES #19)

Found connecting the Cloudflare cost source on CT130: the token saved, but `cost_sync` never ran. Fix `6e6e26c46`
(gated green on the MacBook, selfhost 71/71); image `maple-selfhost:up-6e6e26c4` (`sha256:2c7d5b2a…`) on the
`alerting` container only, others stay `up-593f6100`. First tick 07:07Z: Cloudflare account `af929c6a…`,
2026-08-01 → 2026-11-18 synced (110 days, all US$0: the account's subscriptions are all free tiers).

## Feature — 2026-11-19T08:09Z — Atlas, Proxmox VE and PostgreSQL in Connect a source

`c8295a73b` adds the three push platforms (picker, snippets, source health, MCP descriptors) and the
PostgreSQL infra page. Gated green on the MacBook (20/20; web 126 files, domain 95, ai typecheck).
CT130: api/alerting/scraper/status/electric-sync on `maple-selfhost:up-c8295a73` (`0f6d7ad8`), web on
`maple-web:up-c8295a73` (`ffa02dd5`); ingest/collector unchanged; no migrations. Probe: create+delete
of a `mongodb_atlas`, `proxmox` and `postgresql` source via `/v2/sources` all 200.

## Run 11 — 2026-11-20 — upstream 486316866 → 6854ea260

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261120`;
merge and gated head `0c5d3f5f6` (parents `8ee1fcc57` + `6854ea260`). Not deployed.

- Frozen inputs: fork main `486316866741e5619c943fdcff7c98bf4350a44b`, selfhost tip `8ee1fcc57cb04d5e12cfc75c099ac96548487380`,
  upstream `6854ea2608bb48d37ded826da6ea000ac8835b35`. Previous tip's MacBook ledger confirmed `DONE 8ee1fcc57cb04d5e12cfc75c099ac96548487380`.
- Incoming range: 25 commits, 371 files (+109,903/−5,420): upstream Cloudflare capability handling (#2862),
  status-page cards and rollout-flag removal, sidebar badges, Clerk SDK and impersonation audit, org erasure,
  write-once audit archive, PromQL query bounds, ingest credentials, distilled integrations, and landing.
- Mirror: fork `main` fast-forwarded to `6854ea260` and verified on origin.
- Merge: six #17 conflicts resolved hunk-by-hunk. #2862 supersedes the fork's Cloudflare delta: it preserves
  cached denial on an indeterminate probe, stamps the settings TTL, recovers on definitive allow, and renders
  capped affected entities in passing Setup Health rows. The three Cloudflare-only resolutions match upstream;
  the three shared audit files retain the #16 native-scope and all-kind-parent changes.
- Survival sweep: 13 overlap files. All 42 missing lines were superseded #17 forms (probe/render logic, copy,
  or fixtures); no missing fork behavior or files. Informational status/uptime, navigation and identity deltas
  remained intact. Clerk changes leave the #5 selfhost HMAC wire format intact; the renamed audit intake queue
  is a Worker binding change, and the new replay eraser binding is optional.
- Gates: GitHub `selfhost gates` dispatch returned HTTP 422 (Actions disabled; no run ID).
  MacBook ledger `~/ci/maple-gates/0c5d3f5f68e823c968fa71d8e321562bfe283fb7/ledger`: exact pushed SHA confirmed by `head=` and `DONE`.
  SDK, bundles (no images), eight typechecks and all suites green: QE integrations 512; backend org + Cloudflare
  577 passed / 1 skipped; backend warehouse 188 passed / 524 skipped; domain status 50; status-page 96;
  backend uptime/status 162; scraper 14; selfhost 71; web 1115. The gate now includes CloudflareAnalyticsService.
- bun.lock: regenerated lock byte-identical (`48758b160458c84153ee0b7abc88d15c42dbacd5d8e799a72c39851796cd98af`); no lock commit.

## Run 12 — 2026-11-21, unblocked 2026-11-25 — upstream 6854ea260 → a0eed90f2

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261121`;
merge `06dfdcc04ad14db0d25f62ee934d6132f672f82e` (parents `980ea879cb68f44db41abe74b9a34d80b607a47d`
and `a0eed90f2f95f20f9cd57709113eda66c8b88714`), gated head `07818b0548d179ffec51cbd1c4031a9ddab3f018`. Not deployed.

- Incoming range: 22 commits, 365 files; Fleet and Devices, Grafana imports, Prometheus compatibility,
  Cloudflare Access for ClickHouse, alerts and ingestion fixes, and status-page link previews (#2891).
  Fork `main` already pointed at `a0eed90f2` on resumption and was read back unchanged.
- The original merge passed the suites but failed in-memory preview acceptance: `env.ogImage is not a function`.
  Upstream `5855e6e2cf` is 118 commits beyond this merge's upstream parent; the only status app change is a Wasm
  dependency bump. It does not supply the missing selfhost ports and was not merged in this repair.
- PATCHES #9: Bun now calls upstream's Takumi renderer with packaged Wasm and fonts. Status pages retain an
  explicit shared-host allowlist and both password budgets; remote logo URLs are not fetched by selfhost.
  The regression reproduced the exception before the fix. Source and bundled tests served a real 1200×630 PNG,
  rejected an unknown shared host, and kept password previews private and password attempts bounded.
- GitHub `selfhost gates` dispatch returned HTTP 422 (Actions disabled; no run ID). MacBook ledger
  `~/ci/maple-gates/07818b0548d179ffec51cbd1c4031a9ddab3f018/ledger`: matching `head=` and `DONE`;
  SDK, Docker-free bundles, eight typechecks and all suites green. QE integrations 512; backend org 577 passed /
  1 skipped; warehouse 195 passed / 524 skipped; domain status 50; status-page 111; backend status 162;
  scraper 14; selfhost 73; packaged status 2; web 1116.
- bun.lock: regenerated lock byte-identical (`360d3214d7827897dc743419d212f73b3c89db95e7f4814d00fb87c41ea6b30e`); no lock commit.

## Run 13 — 2026-11-26 — upstream a0eed90f2 → 75fed1715b

Status: **COMPLETE — merged, gated (MacBook), pushed.** Branch `selfhost-homelab-up-20261126`;
merge `f81bf7cf212867cd82319748831d284d96e1202f` (first parent `b577464a329d3f44ed768d6ff2d562533e9d117b`,
second parent `75fed1715b246a5760ec5eaca715aaa6ed2af887`), gated head `02c3e3153ea77146098943bd1faa1a2a5c2f923d`. Not deployed.

- Incoming range: 142 commits, 2590 files; custom roles and namespace-scoped reads, retention policy and read
  horizons, source maps, Services sparklines and commits, status-page incident bars, and docs/landing changes.
  Fork `main` fast-forwarded `a0eed90f2f95f20f9cd57709113eda66c8b88714` → `75fed1715b246a5760ec5eaca715aaa6ed2af887`; verified on origin.
- Resolved 17 conflicting files hunk by hunk. Swept all 46 overlap files, with no missing files and nine old
  lines accounted for: regenerated the MCP descriptors against the merged schemas (fork platforms retained),
  kept viewer gating with server permissions and dashboard action arguments, retained OIDC Members next to
  Clerk Roles, and ported #11 row icons and failure-counted uptime alongside incident-marked bars. The row
  icon regression now covers an isolated failure below upstream's new bar threshold. #14 liveness also applies
  to the new keyboard row navigation. #1's opt-in JSONEachRow writes remain separate from upstream read scoping.
- Regenerated the viewer route table (706 routes); all existing read allowlist IDs still resolve. The session
  signing format is unchanged. The Bun API now supplies the mandatory source-map ports without pretending
  to support durable uploads (#20). The status adapter contract is unchanged; its source and bundled regressions
  passed against the new Takumi Wasm version.
- Mechanical gate fixes: added timestamps to the offline Services sparkline fixture; updated eight package
  and two web status assertions to reflect upstream's changed fixtures with the fork's failed-check semantics.
- GitHub `selfhost gates` dispatch returned HTTP 422 (Actions disabled; no run URL). MacBook ledger
  `~/ci/maple-gates/02c3e3153ea77146098943bd1faa1a2a5c2f923d/ledger` matched the pushed SHA in `head=` and `DONE`.
  SDK, Docker-free bundles, eight typechecks and all suites green: QE integrations 512; backend org/Cloudflare
  607 passed / 1 skipped; warehouse 235 passed / 540 skipped; domain status 69; status-page 118; backend
  uptime/status 162; scraper 14; selfhost 73; packaged status 2; web 1288.
- bun.lock: regenerated lock byte-identical (`acce801629d359c0eadcbd7db1cfbfc568391adffa61424642b44105be835a2b`); no lock commit.

## Run 14 — 2026-11-26 — upstream 75fed1715b → 040f204a61

Status: **COMPLETE — merged, gated (GitHub Actions), pushed.** Branch `selfhost-homelab-up-20261126-2`;
merge `91c5e3ed51a7db7acd0b1f752b39559c5d00cf87` (first parent `e0f79ef9ffa2caa7eac3843d421eea78ad70fd1c`, the
selfhost tip = run 13 close + PATCHES #21; second parent `040f204a61b1b1d85a3b6b849a3bdd2e1edc6a97`), gated head
`d985c82375df1770ff63ce1336c887eeb039eb2b`. Not deployed.

- Incoming range: 2 commits, 54 files; a billing fix for an ended no-card trial (#3062) and the iPhone app prompt
  in the web shell and landing (#3061; `iosPromptUser` yields none without a Clerk user, so selfhost sessions
  never see the card). package.json changes in apps/web, packages/domain, packages/views.
- Mirror: fork `main` fast-forwarded `75fed1715b246a5760ec5eaca715aaa6ed2af887` →
  `040f204a61b1b1d85a3b6b849a3bdd2e1edc6a97`; read back on origin.
- Merge `91c5e3ed51`: auto-merged, 0 conflicts, no markers. Overlap with the fork delta = 6 files
  (`apps/web/src/lab/registry.ts`, `main.ts`, `shell/model.ts`, `shell/view-sidebar.ts`, `update.ts`, `bun.lock`);
  survival sweep over them: zero MISSING lines, no missing files. Upstream's lab entry, prompt flags and sidebar
  call sit beside the fork's Proxmox/Atlas lab entries, integration flags, OIDC sign-in and selfhost identity lines.
- Nothing in the range touches `packages/auth`, `packages/backend/src/platform/{Env,bindings}.ts`,
  `apps/api/src/worker/bindings.ts`, `apps/electric-sync/src/config.ts`, `apps/status` or `apps/selfhost`: no port
  to mirror, and the status adapter contract is unchanged.
- Gate fix of ours: the first Actions run (https://github.com/NevrLabs/maple/actions/runs/45883150371, head
  `91c5e3ed51`) failed in the image-parity step with exit 127. `apps/selfhost/dev/build-images.sh` defaulted `BUN` to
  `~/.bun/bin/bun`, which the GitHub runner (mise, bun on PATH) does not have; runs 3–13 never met it because they
  gated on the MacBook. The script now takes `bun` from PATH first and keeps `~/.bun` as the fallback
  (`d985c82375`, one line). The merge commit is unchanged.
- Gates: fork Actions accepted the dispatch (first GitHub-gated run since run 2). Green run
  https://github.com/NevrLabs/maple/actions/runs/45883547886 at `d985c82375`, dispatch headSha equal to the branch
  head. SDK, Docker-free bundles, eight typechecks and all suites green: QE integrations 512; backend org/Cloudflare
  607 passed / 1 skipped; warehouse 235 passed / 540 skipped; domain status 69; status-page 118; backend
  uptime/status 162; scraper 14; selfhost 73; packaged status 2; web 1291.
- bun.lock: the run's regenerated lock (artifact `bun-lock`) is byte-identical to the committed merged lock
  (`ee73665e3339dc81956eee7007d567f0cb22081685e9fde77cc0bc21fb84c429`); no lock commit.
## Run 15 — 2026-11-27 — upstream 040f204a61 → 167ca4f0a2

Status: **COMPLETE — merged, gated (GitHub Actions), pushed.** Branch `selfhost-homelab-up-20261127`;
merge `b338558657e309b271a46ae64c468c87abcae85f` (first parent `6f356297a6f437cd3b33a34a692c36612ae05300`,
the selfhost tip = run 14 close; second parent `167ca4f0a23266e94b99b2da6787ad866649d405`), gated head
`370e57214dc9ed0a1bdc20ecd6c0d7dcde291ab6` (merge + route table regeneration + gates extension). Not deployed.

- Incoming range: 3 commits, 128 files (+41.9k/−0.6k; 70 of the files are the new `apps/ios` on-call app,
  #3063): iOS on-call with pages, the schedule, widgets and a test page; the Kubernetes collector installed
  with Alchemy or Terraform from the install modal and the Connect-a-source snippets (#3071, pinned to one
  cluster by #3072); on-call paging over APNs (`Apns.ts`: single-flight provider-token cache, topic
  allowlist, background widget push); the mobile client as an audit actor; new on-call overview and widget
  on-call/pages endpoints. One new PG migration, `20261126154108_alert_member_notifications_user_idx`
  (`CREATE INDEX IF NOT EXISTS` on `alert_member_notifications (org_id, user_id)`: additive). No
  package.json or lock change.
- Mirror: fork `main` fast-forwarded `040f204a61b1b1d85a3b6b849a3bdd2e1edc6a97` →
  `167ca4f0a23266e94b99b2da6787ad866649d405`; read back on origin.
- Merge `b338558657` (separate worktree; the main checkout's uncommitted postgres-integration work untouched):
  1 conflict, resolved by hand. `apps/web/src/page/sources/kit/snippets.test.ts`: the fork's
  infrastructure-sender test and upstream's two Alchemy/Terraform snippet tests were both appended at the same
  EOF anchor; both kept. Auto-merged overlaps checked by token: `sources/kit/snippets.ts` keeps the
  Proxmox/Atlas/PostgreSQL snippet cases beside upstream's Alchemy/Terraform Kubernetes tabs; `lab/registry.ts`
  keeps `/lab/proxmox`, `/lab/atlas`, `/lab/postgres` and `/lab/bench/ui-lag` beside upstream's new
  `/lab/install-modal`.
- Survival sweep (`040f204a61` → `6f356297a6`): 3 overlap files, zero MISSING lines, no missing files.
- Wire surfaces: nothing in the range touches `packages/auth`, `packages/backend/src/platform/{Env,bindings}.ts`,
  `apps/api/src/worker/bindings.ts`, `apps/electric-sync/src/config.ts`, `apps/status` or `apps/selfhost`.
  `MobilePushService.layer` (new in the API service graph) needs only `ApnsClient` (plain HTTP client plus the
  already-ported `APNS_PRIVATE_KEY` secret; unconfigured = no-op), `LiveActivitiesService`,
  `MobileDevicesService` and `OrgMembershipService`: no port to mirror. Session format and the status adapter
  contract are unchanged.
- Post-merge `370e57214d` (not a text conflict): the viewer route table regenerated on the MacBook from the
  merged tree (706 → 711 routes: `oncallOverview.retrieve`, `widgetOnCall.retrieve`, `widgetPages.list`,
  `widgetPages.acknowledge`, `mobileDevices.testPage`); the two new POST routes are not allowlisted, so viewers
  stay refused. Gates extended: `apps/web/src/page/sources/kit` (this run's conflict surface, previously
  ungated) joins the web merge-surfaces suite in `gates.yml` and `scripts/mac-gates.sh`.
- Gates: fork Actions accepted the dispatch. Green run
  https://github.com/NevrLabs/maple/actions/runs/45926789762 at `370e57214d`, dispatch headSha equal to the
  branch head (checked at queue time and on the completed run). SDK, Docker-free bundles, eight typechecks and
  all suites green: QE integrations 512; backend org/Cloudflare 607 passed / 1 skipped; warehouse 235 passed /
  540 skipped; domain status 69; status-page 118; backend uptime/status 162; scraper 14; selfhost 73; packaged
  status 2; web 1300.
- bun.lock: the run's regenerated lock (artifact `bun-lock`) is byte-identical to the committed merged lock
  (`ee73665e3339dc81956eee7007d567f0cb22081685e9fde77cc0bc21fb84c429`); no lock commit.

## Feature — 2026-11-27 — MongoDB Atlas: clusters by project on `/infra/atlas` (PATCHES #18) and a Cloud cost provider (PATCHES #23)

Status: **COMPLETE — merged, gated (GitHub Actions), pushed. Not deployed.** Branch `selfhost-homelab-up-20261127-2`
from the run-15 docs tip `5ad30c5f2e04084213f8a082a4ffa4c8d6f4ff43`: `selfhost-mongodb-cost` (`beb2e69cca`) merged
--no-ff as `17ae71d272`, `selfhost-atlas-hierarchy` (`c13320db10`, the Atlas page rewrite that had sat uncommitted on
`e0f79ef9ff`, rebased onto the same tip) as `9960786cdc`; gates extension `7e185df97a`; lab fixture fix `75e783f7fc`
= gated head.

- Cost provider (PATCHES #23): an org pastes an Atlas service account (`<clientId> <clientSecret>`); the API checks
  it with Atlas, seals it in `cost_connections` and makes the `cost_sources` row (`PUT/DELETE /internal/cost/mongodb`,
  `mongodbCost.set/remove`; route table 711 → 713, both refused for viewers by the default non-GET rule). The sync
  reads the Admin API v2 (`orgs`, `invoices`, `invoices/:id/lineItems:search`; one token per source cached an hour,
  a retired token replaced once) into `cost_daily`: one row per usage day × `<project>/<cluster>` × SKU, cents as
  USD, the newest two days `estimated`; 12-month history, `lagDays: 1`. No DB migration (`provider` is plain text).
  Web: MongoDB Atlas in the Add-a-source cloud group, replace/remove like the other credential providers.
- Atlas page (PATCHES #18 rewritten): cluster table by project (members up, primaries, connections, ops/s, queue)
  and one member table per cluster; a cluster is healthy when every member reports in its set and every replica set
  has exactly one live primary. Lab: `/lab/atlas?state=live|multi|offline|empty|loading`.
- Gates: the web merge-surfaces suite now also runs `src/page/cost`, `src/page/infra-integrations/atlas` and `src/lab`
  (`gates.yml` and the skill's `scripts/mac-gates.sh`). First dispatch 45983182968 failed on that new suite only:
  `cost-fixture.test.ts` iterates every credential provider and the synced lab scenario lacked the new source;
  fixed in `75e783f7fc`. Green run https://github.com/NevrLabs/maple/actions/runs/45984095344 at `75e783f7fc`,
  headSha equal to the branch head (queue time and completed run). QE integrations 512; backend org/Cloudflare
  607 passed / 1 skipped; warehouse 235 / 540 skipped; domain status 69; status-page 118; backend uptime/status
  162; scraper 14; selfhost 73; packaged status 2; web 1582 (130 files).
- Before dispatch (MacBook): backend cost suite 457/457 (new: provider 6, connection service 6, normalize 4),
  web cost + atlas + lab 185/185, atlas/shell/route/view.lazy 538/538; typecheck domain, backend, web green
  (`apps/api` reports only the pre-existing `@maple-dev/alchemy/telemetry` module error in `worker-telemetry.ts`);
  oxlint clean on every touched file; oxfmt clean on the cost files (the three Atlas-side files oxfmt would rewrap
  are pre-existing upstream lines, left alone).
- bun.lock: the run's artifact is byte-identical to the committed lock (`ee73665e3339dc81956eee7007d567f0cb22081685e9fde77cc0bc21fb84c429`); no lock commit.
- Deployment: owner gate, both targets. The alerting container needs egress to `cloud.mongodb.com` only once a
  source is saved; the API needs it when the credential is checked.

## Deploy — 2026-11-27T11:32Z — feature line @ `75e783f7fc` on CT130 (owner go)

CT130 api, alerting, scraper, electric-sync, migrate and web run `up-75e783f7` (selfhost `sha256:c0b4b5314f88…`,
web `sha256:e2c6f55e1c69…`; built on the MacBook colima, linux/amd64, ledger `~/ci/maple-images/up-75e783f7/`;
streamed MacBook → talos → CT130 `docker load`, loaded IDs equal to the builder's). Replaces `up-c8295a73` (api set,
run 11) and `up-8ee1fcc5` (web). status stays `status-07818b05`; ingest/collector stay `up-593f6100`; postgres,
electric, proxy and cloudflared untouched (container IDs and StartedAt unchanged). Writers stopped 11:31:16–11:32:08Z.
- Preflight: Setup Health 36 pass / 10 fail with exactly the accepted IDs (2026-11-19 baseline); no count growth.
- Backups: PBS `ct/130/2026-11-27T11:27:52Z` on pbs-deepvault (11.49 GB, rc 0); quiesced `pg_dump -Fc`
  sha256 `3a5793378964721164a42c2711b980b57bef7f68e0f551366656246be22b67c1` in
  `/opt/maple/backups/feature-75e783f7-20261127T111324Z/`.
- Rehearsal on CT130 (hot dump → scratch `postgres:17-alpine` → the candidate `migrate.js`): 212 → 239 PG
  migrations, 154 tables. Live `migrate`: the same 27, plus 7 ClickHouse migrations from runs 12–15
  (`cli.js apply`: "7 migrations and 0 features applied"). The CH delta was not rehearsed: it was looked for in
  `packages/clickhouse-cli` only and reported empty; the compose `migrate` applied them without error.
- Post: `/_api/health` 200; `DELETE /_api/internal/cost/mongodb` 401 (route present, refused without a session);
  0 restarts; Setup Health 36/10, same IDs (STAT-02 at 2 services, within the accepted count). Ingest logged six
  `Collector forwarding failed` lines in the two seconds after its restart and none since. Two `traefik` error
  incidents opened at 11:31:27Z (the stop window) and resolved; the open `hermes-gateway` incident predates this.
- Rollback (images only; the PG migrations are not reversed — additive but `drop_morph_spend_readings`):
  restore `compose.override.pre-feature.yaml` from the backup dir, then
  `docker compose up -d --no-deps --pull never --force-recreate api alerting scraper electric-sync migrate web`.
- Not applied on CT130: PATCHES #21 compose/retention files (`compose.yaml`, `ch-retention` SQL) and the
  ingest/collector changes of runs 12–15.

## Deploy — 2026-11-27T15:28Z — feature line @ `89c696f0` on Noovoleum (owner go, PR merged after green checks)

infra-deploy-docker #156 (squash `67af085`): all four images on `89c696f0` (fork CI run 46021822048, digests pinned),
rehearsed on the post-#154 backup (PG 238 → 239, CH 75 → 75, gate PASS, ciphertexts all v2/v3). Accepted at 15:31Z:
running images == pins, restarts 0, ledgers 239 / 75, fresh rows flowing, `PUT/DELETE /internal/cost/mongodb` 401,
0 secret-related errors. Details, rollback and the pre-existing `alert_checks` audit-drop note: Noovoleum ledger
`~/noovoleum/.sessions/maple-noovoleum-20261104/STATUS.md` (2026-11-27T15:35Z).

## Merge — 2026-11-27 — `selfhost-aws-cost-credits` (PATCHES #22) absorbed into the selfhost line

`89c696f059` merges the branch that Noovoleum runs as `33170901` (AWS Cloud Cost gross usage, credits as rows of
their own) so the next Noovoleum upgrade keeps it; the MongoDB Atlas cost provider is PATCHES #23 from here on.
Gates green https://github.com/NevrLabs/maple/actions/runs/45989895573 at `89c696f059`. Not deployed.

## Feature — 2026-11-28 — Atlas source health (#24), Twilio cost provider (#25), Twilio delivery logs (#26)

On the company Maple, Sources showed MongoDB Atlas "Waiting for data" while `/infra/atlas` had three live members:
the scrape runs in the shared ClickStack collector and forwards under the default key, so the source row's own
`last_used_at` never moved. #24 dates an infrastructure push source's health by its series instead (one
`max(TimeUnix)` read per platform per list). #25 is Twilio on the Cloud cost page (#23's shape, usage records).
#26 is the selfhost `twilio` exporter: Twilio's message and call logs as OTLP logs under the `twilio` service,
failures as errors, behind compose profile `twilio`.

Gated green on `c54b9cd12f` (`selfhost gates` run 46066753197; images run 46066757280: `maple-selfhost:c54b9cd1`
`sha256:43456b85…`, `maple-web:c54b9cd1-noovoleum` `sha256:be5b8ef3…`, ingest `sha256:30609e7b…`, collector
`sha256:deb0b050…`). Not deployed: Noovoleum pin bump + the `twilio-exporter` service are staged in
infra-deploy-docker #157 (awaiting the owner's go and the three Twilio secrets); CT130 awaits the owner's go.
## Run 16 — 2026-11-28 — upstream 167ca4f0a2 → 01a97f25a7

Status: **COMPLETE — merged, gated (GitHub Actions), pushed.** Branch `selfhost-homelab-up-20261128`;
merge `394a773239d48ca10dfb94be99886521d6c749a4` (first parent `0a5d924b29319eb33c9a84bb386804db094d45a1`, the
selfhost tip = run 15 close + the 2026-11-27/28 feature lines and the #22 merge; second parent
`01a97f25a7f91eb86d45bde9958a692aabbc149c`), gated head `8df4fc93d6e2ee2243bf07510e432da79b758cfb` (merge +
one typecheck fix). Not deployed.

- Incoming range: 15 commits, 322 files (+65.4k/−2.2k): access decisions on the request span with audited
  refusals and an access catalog (#3081: every API group's `EndpointAccess` `"handler"` marker became
  `handlerChecks(<permission>)`; uptime monitor list/get moved from `requires("telemetry:read")` to
  `handlerChecks("uptime_monitors:manage")`), Google Ads sign-up conversions (#3082; new optional secret
  `GoogleAdsConversionsPassword`, raw router answering 503 until it is set), uptime billing past 10 monitors
  (#3088), agent-session evaluation scores (#3085–#3087), AWS PrivateLink offer (#3084), AI credits (#3083),
  escalation-step warning (#3080), histogram window partitioning (#3075), shared setup/recipe kit for collector
  installs (#3073/#3074), PR-review TEL-02 (#3089), landing docs (#3091), dependency sweep (#3090: effect 4.1.7,
  effect-orm 1.3.0, workers-types 5.20261127.1 patches, bun 1.4.4 → 1.4.5 in `packageManager` and `mise.toml`).
  Two new PG migrations, both additive (`CREATE TABLE IF NOT EXISTS`): `ad_click_erasures`, `ad_conversions`
  (+ index), `ai_evaluation_runs`.
- Mirror: fork `main` fast-forwarded `167ca4f0a23266e94b99b2da6787ad866649d405` →
  `01a97f25a7f91eb86d45bde9958a692aabbc149c`; read back on origin.
- Merge `394a773239` (separate worktree; the main checkout's uncommitted postgres-integration work untouched):
  2 conflicts, both in the web sources lab, resolved by hand:
  - `apps/web/src/lab/entries/sources.ts`: the fork's `labPlatform()` reader (`?platform=` for the push page,
    #26) collided with upstream's own `?platform=` lab flag (#3073), decoded once in `defineShellLab` and carried
    on the model. Upstream's shape taken: the file equals upstream and the auto-merged duplicate
    `PushSourcePlatform` import is gone. The four MISSING sweep lines are that helper (superseded).
  - `apps/web/src/page/sources/kit/snippets.test.ts`: the fork's infrastructure-sender test (Proxmox, Atlas,
    PostgreSQL, Twilio) kept beside upstream's recipe-based Kubernetes test (`sourceRecipes`; Kubernetes
    `sourceSnippets` now `[]`). The one MISSING line is the fork's oxfmt-wrapped
    `expect(code("alchemy")).toContain(`, replaced by upstream's `textOf`.
  Auto-merged overlaps checked by token: `sources/kit/snippets.ts` keeps the four fork cases beside
  `sourceRecipes`; `lab/registry.ts` keeps the fork lab entries; `route/search.ts` keeps `oidc_error`/`dead`;
  `settings/view.ts` keeps `SelfhostMembers` beside upstream's `isHosted` ingestion input; MCP descriptors:
  the fork (`list/manage_ingest_source`) and upstream (agent sessions/evaluations) hunks are disjoint, no
  regeneration; #13 `tier` beside upstream's uptime billing fields; `http-graph.ts`/`service-graph.ts` keep the
  fork's cost groups beside upstream's `GoogleAdsConversionsRouter` and `SessionCheckScoresService`.
- Survival sweep (`167ca4f0a2` → `0a5d924b2`): 13 overlap files, the 5 MISSING lines above, no missing files.
- Wire surfaces: `packages/auth` only bumps `@clerk/backend`; nothing touches
  `packages/backend/src/platform/{Env,bindings}.ts`, `apps/api/src/worker/bindings.ts`,
  `apps/electric-sync/src/config.ts`, `apps/status` or `apps/selfhost`. The new secret is optional and read
  through the `process.env` spread in `ports.ts` (unset → 503 on that route); `AiSessionReadService` and
  `SessionCheckScoresService` take `OrganizationFeatureFlagsService` inside upstream's `HttpServicesLive`.
  Session format and the status adapter contract are unchanged.
- Route table regenerated on the MacBook (`~/ci/maple-gates/regen-16/`, head asserted == the merge): 715
  routes, the same (method, path, id) set as the committed table — the Google Ads router is a raw route, not
  an HttpApi endpoint — so only oxfmt line wrapping differed; not committed.
- Gate fix of ours: the first Actions run (https://github.com/NevrLabs/maple/actions/runs/46096770646, head
  `394a773239`) failed the domain typecheck: #3081 removed the `"handler"` marker the fork's #23/#25 cost groups
  used. Both now `handlerChecks("integrations:manage")`, which the shared cost-connection handlers already
  check (`8df4fc93d6`). The merge commit is unchanged.
- Gates: fork Actions accepted both dispatches. Green run
  https://github.com/NevrLabs/maple/actions/runs/46097088568 at `8df4fc93d6`, dispatch headSha equal to the
  branch head (queue time and completed run). SDK, Docker-free bundles, eight typechecks and all suites green:
  QE integrations 512; backend org/Cloudflare 608 passed / 1 skipped; warehouse 235 passed / 540 skipped;
  domain status 69; status-page 118; backend uptime/status 162; scraper 14; selfhost 77; packaged status 2;
  web 1590 (131 files).
- bun.lock: the run's regenerated lock (artifact `bun-lock`, bun 1.4.5) is byte-identical to the committed merged
  lock (`c736e1c603798d4eca977cf78ed3ad029dea50299c276a311c678a038590e0dd`), as the MacBook's was under 1.4.4;
  no lock commit.
- Deploy notes (owner gate): two additive PG migrations; `packageManager`/`mise.toml` now bun 1.4.5 while
  `apps/selfhost/dev/build-images.sh` still bundles on `oven/bun:1.4.4-slim` (upstream's own scraper and sandbox
  Dockerfiles also still pin 1.4.4) — align with the next image build.

## Merge — 2026-11-28 — `selfhost-atlas-review-fixes` (PATCHES #18, review round 3) absorbed into the selfhost line

`662edd9f6f` merges the round-3 review fixes for `/infra/atlas` (`1d2477e893`, on `d60089d8d7`): the operation-mix
legend shows only with its lane, the loading rail no longer pushes the page column sideways, the health tile keeps
its sentence on hover, a member that is neither primary nor secondary is named so (badge `Other state`), lane
thresholds carry 56 px of slack for a 17 px scrollbar, and the lab gains a `degraded` state. Web only: no migration,
no API route, no compose change. Before the merge the commit was gated on its exact head on the MacBook (tree
`010604941c` equal before and after the formatter; CI's web steps at 1592 and 6215 tests; a six-state lane sweep
from 360 to 1560 px). Gates green https://github.com/NevrLabs/maple/actions/runs/46118166217 at `662edd9f6f`
(web merge surfaces 131 files); CI's regenerated `bun.lock` is byte-identical, so no lock commit. Not deployed:
only the `web` image changes, and the run-16 images staged on CT130 (`up-d60089d8`) predate this merge.

## Deploy — 2026-11-28 — run 16 on CT130 (owner go)

DECISION OF RECORD 2026-11-28T02:40Z: Raisal, this thread (T3 Code, Maple sync thread): "if not, deploy it".
Scope: CT130 api, alerting, scraper, electric-sync, migrate and web from `selfhost-homelab-up-20261128` @ gated head
`d60089d8d736360f135dd4ffee6366c145615ddb` (run 16 merge + the #3081 typecheck fix + the bundle-stage bun 1.4.5 pin;
gates https://github.com/NevrLabs/maple/actions/runs/46099491904 green at that SHA; this docs commit sits above it and
changes no image input). Covers: live PG migrations 239 → 241 (two additive migrations, three new tables) and CH
75 → 76 (migration 0076 rebuilds `ai_evaluations_mv` and `ai_evaluations_span_events_mv`; `TO` target, no stored rows
lost, new definition applies to new data), bounded recreate, backups and rehearsal. Stays separate: Noovoleum (own gate;
infra-deploy-docker #157 still staged with the three Twilio secrets outstanding), the `twilio-exporter` compose service
(compose profile `twilio` not enabled on CT130; #26 is in the image, off), destructive DB restore, ingest/collector
images (stay `up-593f6100`), status (`status-07818b05`).

Status: **COMPLETE — deployed and accepted on CT130 2026-11-28T06:58Z** (details after the preflight notes). Preflight 02:41Z: Setup Health 36 pass / 10 fail, exactly the
accepted IDs (CFG-ATTR-01 8, ING-01 2, LOG-01 6, LOG-02 2, RES-02 45, RES-04 53, RES-05 53, STAT-02 2, STAT-04 1,
TRC-01 1), no new ID, no count growth. Secret envelopes: every `*_ciphertext` column holds only `v2.`/`v3.` values
(22 columns, 0 legacy) — no reseal. CH rehearsal 02:49Z on clickhouse-01: empty-DDL clone of `logs`, `traces`,
`ai_evaluations` in scratch `maple_rehearsal_16`, the four 0076 statements applied (no live-qualified target), a
synthetic boolean `true` score read back as verdict `pass`, scratch database dropped and absent, live ledger 75/75 and
both live views unchanged. Prep manifest `/opt/maple/backups/run16-d60089d8-20261128T024522Z/` (PG ledger 239, 12
containers).
- Preflight hold 06:11Z: a fresh read showed STAT-04 grown 1 → 2 (`kaneo-dev-api` + `hermes-gateway`, traces starting at
  an Internal `agent.turn`); stopped before any stop/edit on CT130 and asked; owner "go" (this thread) accepting
  STAT-04 at 2. Recorded in talos `~/deploy/maple/STATUS.md` (hold + decision lines).
- Images: MacBook `mi-up.sh` from the gate checkout at `d60089d8d7` (bun 1.4.5, colima linux/amd64), ledger
  `~/ci/maple-images/up-d60089d8/`: `maple-selfhost:up-d60089d8` sha256:b94412076d90…, `maple-web:up-d60089d8`
  sha256:101e37a0ab4d…; webcheck (Zitadel label, LAN ingest URL, no Noovoleum SSO, MongoDB Atlas) green. Streamed
  MacBook → talos → CT130 in under two minutes (not the 20 min of the last deploy); compressed archive sha256
  `c1461912db8c6450f71a76a2d35c61e7593b96b37701c229c8c521667a3ac2f7` equal at sender and receiver; loaded IDs equal
  the builder's.
- Backups: PBS `ct/130/2026-11-28T02:54:21Z` (11.15 GB, rc 0; taken ~3.8 h before the cutover, before the host
  reboot below) + quiesced `pg_dump -Fc` sha256 `6c739985c8ba08c7dfddd02fab14c04f3dd19f56099c7ddb331592900584c19c`
  (8.7 MB) in `/opt/maple/backups/run16-d60089d8-20261128T024522Z/` (`compose.override.pre-run16.yaml`,
  `override.diff` = the six image pins, `cutover.sh`/`rehearse.sh`/`verify.sh`, ledgers beside it).
- PG rehearsal (CT130, scratch `postgres:17-alpine` from a hot dump sha256 `e04f8d94…`): 239 → 241, 157 tables, the
  candidate's `migrate.js` applied exactly `20261127122815_ad_conversions` and `20261127164750_ai_evaluation_runs`.
- Host incident before the cutover: akasha (the Proxmox host of CT130 and clickhouse-01) rebooted uncleanly between
  06:11Z and 06:39Z (boot 06:43:57Z; its journal has no entries between 2026-11-04 and this boot, so the cause is not
  recoverable from it). Every CT130 container restarted at 06:45Z (status restarts=2, alerting 1 during boot
  recovery). Waited for telemetry to resume (metrics/logs at 06:52Z, health 200) and took two Setup Health reads
  (06:53:15Z, 06:54:16Z): 36/10, exact baseline IDs, STAT-04 back to 1. Nothing of this deploy was running when it
  happened. Three `grafana` error issues opened at 06:46:00Z with three Discord deliveries (success) — from the reboot,
  before the cutover.
- Cutover 06:54:32–06:55:28Z (writers stopped 06:54:32, recreated 06:55:07: 35 s). `migrate` applied PG 239 → 241 and
  ClickHouse 75 → 76 (`apply 76`, "1 migrations and 0 features applied"); both `ai_evaluations*` views carry the new
  definitions.
- Acceptance 06:56–06:58Z: api, alerting, scraper, electric-sync and web run `up-d60089d8` with IDs equal to the
  builder's; status `status-07818b05`, ingest/collector `up-593f6100`, postgres/electric/proxy/cloudflared keep their
  images and the StartedAt the host reboot gave them (06:45Z; ingest restarted by the cutover at 06:55:07 as designed);
  restarts 0 since; health 200; `DELETE /internal/cost/twilio` and `PUT /internal/cost/mongodb` 401 (routes present,
  refused without a session); `GET /internal/google-ads/conversions.csv` 503 (new raw route, not configured) and an
  unknown path under it 404; web bundle in the container: 2 Zitadel chunks, 0 Noovoleum SSO, 2 LAN-ingest; Setup Health
  36/10, exact baseline IDs, STAT-04 1, STAT-02 2; incidents and deliveries since the cutover 0; api/alerting/ingest
  logs clean.
- Not applied: `twilio-exporter` compose service (profile `twilio`), PATCHES #21 compose/retention files, ingest/collector
  images. Rollback (images only; migrations not reversed, all additive): restore `compose.override.pre-run16.yaml`
  from the backup dir, then `docker compose up -d --no-deps --pull never --force-recreate api alerting scraper
  electric-sync migrate web`.
- Noovoleum: separate owner gate (infra-deploy-docker #157 staged; Twilio secrets outstanding).
## Deploy — 2026-11-28 — Atlas review fixes (PATCHES #18 round 3), web only, on CT130 (owner go)

DECISION OF RECORD 2026-11-28T06:37Z: Raisal to the Atlas worker thread ("coordinate with [Reconcile Maple upstream
#2], go for it all"; "all" = merge the review fixes, gate them, get them deployed), relayed in that worker's handoff and
verified by reading the thread. Scope: CT130 `web` only, `maple-web:up-662edd9f` built from `662edd9f6f` (the gated
merge head, https://github.com/NevrLabs/maple/actions/runs/46118166217; the two docs commits above it change no image
input). The merge touches web only: no migration, no API route, no compose change.

Status: **COMPLETE — deployed and accepted 2026-11-28T07:16Z.**

- Preflight 07:05Z: Setup Health 36/10, exact baseline IDs, STAT-04 1.
- Image: MacBook `mi-up.sh` at `662edd9f6f` (bun 1.4.5; ledger `~/ci/maple-images/up-662edd9f`), `maple-web:up-662edd9f`
  sha256:cd8a8683004386f0f7b2209b5db859e4097422b1fe4b2d617bc8ce52e49351b1, webcheck green. Streamed in 25 s; compressed
  archive sha256 `4d94a936acaa3f989c9c5761f1260bebd739e76222040abf9eba8bb4bb795dc2` equal at sender and CT130; loaded
  ID equal to the builder's. The same build's `maple-selfhost:up-662edd9f` (sha256:20510d7f…) was loaded but not
  deployed: the selfhost sources are those of `d60089d8d7`.
- Rollout 07:09:51–07:10:57Z: the override's web pin only (`override.diff` = one line), `up -d --no-deps --pull never
  --force-recreate web`; no writer stop, no dump. Backup dir `/opt/maple/backups/atlas-r3-662edd9f-20261128T070611Z/`:
  `compose.override.pre-atlas-r3.yaml` is the rollback (restore it, recreate `web`), with the manifests, cutover and
  verify scripts. A first launch was a no-op (a mis-backgrounded `cat` shipped a 0-byte script; the override stayed
  untouched) and was redone.
- Acceptance: `maple-web-1` on `up-662edd9f`, ID cd8a8683…, restarts 0; the other 11 containers identical to the
  pre-rollout manifest (image, ID, StartedAt); the image's assets carry the round-3 strings ("Other state", "a member
  not primary or secondary") and the Zitadel label; health 200; Setup Health 36/10 then 37/9 on consecutive reads
  (TRC-01 flickering; no new ID, STAT-04 1); 0 incidents and 0 deliveries since the rollout.
## Noovoleum — 2026-11-28 — upgrade re-staged at `662edd9f` (PR 157 updated, not merged)

Status: **STAGED at first; merged and deployed 16:10Z — see "Deploy — 2026-11-28T16:10Z — run 16 + Atlas review round 3 on Noovoleum" below.** infra-deploy-docker #157 (branch
`maple-c54b9cd1-twilio`, head `082ea679ab`) now pins all four images to the fork CI build of `662edd9f` (images run
46120727997, multi-arch index digests: selfhost `261730da…`, web `-noovoleum` `8a6eb27e…`, collector `6320960d…`,
ingest `01852ab4…`), replacing the c54b9cd1 pins.

- Two defects in the earlier staged head, both fixed: the c54b9cd1 selfhost image had no `/app/twilio.js` (the images
  workflow's inline recipe had not mirrored #26's bundle line; `noovoleum-images` `c60beaa5aa` mirrors it, EXPOSE 3479
  and the bun 1.4.5 pin, and the 662edd9f image lists `twilio.js`), and nine image lines carried a doubled digest prefix
  (`@sha256:sha256:<hex>`), which Docker rejects. Stray `tmp-pr-body.md` dropped.
- Range since the deployed `89c696f0`: run 16 (PG 239 → 241, two additive migrations, three new tables; CH 75 → 76,
  migration 0076 rebuilds the two `ai_evaluations` views), #24, #25, #26 and the #18 round-3 web fixes.
- Rehearsal on the exact selfhost index digest (MacBook, `~/ci/maple-noov/rehearse-662edd9f.sh`, copy of the post-#154
  dump `dump4`): PG restore 0, 238 → 241, every secret slot v2/v3; CH 132 tables, ledger seeded 75 → 76, `apply 76`,
  `migrate-gate: PASS`, `retention-assert ok` (10 tables).
- Local mirrors: `stacks.toml` parses, no plaintext `.env`, `check-registry` self-test PASS and `registry ok`. The
  merge (deploy) is the owner's gate; the homelab already runs `662edd9f` for web.
- 11:07Z follow-up (Atlas worker handed its open items over): CT130's warehouse carries no Atlas telemetry —
  `metrics_gauge` has 0 rows with a `mongodb*` metric name in the 90-day window (the TTL), and the homelab collector
  config has no Atlas/Prometheus/mongodb job — so `/infra/atlas` on CT130 is empty by data absence (sidebar row hidden
  by its presence probe), not because of the akasha reboot; the earlier "0 `mongodb_up` rows" observation is closed.
  The page's data was verified against the Noovoleum warehouse only. An independent review of the round-3 commit
  `1d2477e893` (the one the Atlas worker's delegate could not run) was started on this thread; result to follow.

## Review — 2026-11-28 — `/infra/atlas` round-3 fixes (`1d2477e893`): independent review SHIP, follow-up `747add1edd`

The review the Atlas worker's delegate could not run was done by this thread's delegate (read-only, on the commit):
**SHIP, no blockers** — all ten fixes do what their table says at every call site; the new tests fail if their fix is
reverted; no sibling page shares the touched pieces. Findings were text and evidence corrections, fixed in
`747add1edd` (gates https://github.com/NevrLabs/maple/actions/runs/46140328099 green at that SHA, headSha == branch
head; lock byte-identical, no lock commit): the trend/oplog lane threshold is need + 52 (960 → 1012, kept so a 1280 px
window with the sidebar open keeps the lane; name 148 px there, not 152); with several clusters the tile now reads
"N clusters, every replica set with a primary" / "N clusters with a replica set missing its primary" (two scenes for a
two-set cluster beside a second project); the router/config-server note now says a `mongos` has no `rs_state` (listed
as `Other state`, cluster red) while a config server is itself a replica set and would count as one. PATCHES #18 also
records that the tile's hover title is set on the page (the kit file is upstream's) and that the Proxmox/PostgreSQL
loading rails stay as they are (same shape, overflow unmeasured). Left as is: the label-less-primary edge case (labels
come from one sample, so it cannot happen with this scrape). The evidence bundle's two overclaims (render
byte-identity, "5 new tests") were corrected in `/home/rpw/work/maple-atlas-shots/follow-up/README.md`.
Not deployed: copy and comments only; it rides the next bump (PR 157 stays at `662edd9f`).

## Deploy — 2026-11-28T16:10Z — run 16 + Atlas review round 3 on Noovoleum (owner go, PR 157 merged after green checks)

DECISION OF RECORD 2026-11-28T16:10:33Z: Raisal, this thread (T3 Code, Maple sync thread): "go" — sent after the
staging report and the review entry, read as the deploy go for this stack (the one open gate). The report said so, so
that a different reading could still hold the merge; none came.

Range: `89c696f0` → `662edd9f` = run 16 (PG 239 → 241, two additive migrations, three new tables; CH 75 → 76, migration
0076 rebuilds the two `ai_evaluations` views), #24, #25, #26 and the #18 round-3 web fixes.

PR: infra-deploy-docker #157, final head `52c5ee3388` on top of the re-staged `082ea679ab`. The `twilio-exporter`'s
compose profile is **not** enabled: without its three secrets the exporter exits 1 and Compose restarts it, so
`stacks/stacks.toml` is unchanged and the service definition rides along inactive. Enabling it later = the
`COMPOSE_PROFILES` block, the secrets in `.env.encrypted` and the state directory (that merge recreates the stack).
All 4 checks green on that head; main unchanged since #156 (`67af085`); no other PR mid-change on the stack; the four
images pulled by digest on the host before the merge (3–8 s each, anonymous).

Status: **COMPLETE — merged, deployed and accepted 2026-11-28T16:18Z.**

- Merged 16:10:35Z (squash `75b54e42b2`); deploy.yml run
  https://github.com/noovoleum/infra-deploy-docker/actions/runs/46163733842 success (headSha equal to the merge SHA;
  route, validation, Deploy to Komodo, notifications). The recreate announcement went to the supervisor thread before
  the merge; its answer 16:10:22Z: no alert/measurement window open, proceed (a ~30–60 s telemetry gap during the
  ingest + collector restart, same as #153/#156).
- Komodo recreated 16:11:48–52Z: init-dirs, migrate (1 migration + 0 features, exit 0), ch-retention (exit 0,
  `retention-assert ok`), electric-sync, status, web, alerting, api, otel-collector, ingest, scraper. postgres,
  electric, proxy, guard, cloudflared and backup untouched.
- Acceptance (SSM, `maple-noov-accept.sh`) 16:12:22Z and 16:18:01Z: clone `75b54e4`; every running image equal to its
  pinned `662edd9f` digest (selfhost `261730da…` ×7, web `8a6eb27e…`, collector `6320960d…`, ingest `01852ab4…`);
  restarts 0; PG 241, CH 76; `migrate-gate: PASS`; freshness metrics_gauge 21 s, logs 15 s, traces 14 s; from inside
  `api`: `DELETE /internal/cost/twilio` 401, `/internal/cost/mongodb` 401, control 404, Google Ads raw 503
  (unconfigured); web bundle `index-DgsMmLs5.js` carries "Other state" (Atlas round 3) and the SSO strings; `/app`
  lists `twilio.js`; no `twilio-exporter` container.
- Errors: api, ingest, collector, scraper, electric-sync, status 0 error-level. alerting 2 = the pre-existing class
  (rules `eb592ac6…` / `329c1907…`, ClickHouse `HTTP 408 TIMEOUT_EXCEEDED` at 25 s; the 16:06Z baseline before the
  deploy had 8 per 20 min) — not from this upgrade; those two rules never evaluate. Pre-existing WARN, unchanged:
  `MAPLE_SESSION_SIGNING_SECRET` not set (session tokens signed from the root password) — the key holder's call.
- Seen in the deploy log, not this stack: `stacks/maple-agent` and `sg-prod-maple-agent` `.env.encrypted` lack
  `MAPLE_INGEST_KEY` (compose interpolation error during validation; those stacks were unchanged and not deployed).
- Rollback: revert of `75b54e42b2` (migrations forward-only, additive). Ledger: Noovoleum
  `~/noovoleum/.sessions/maple-noovoleum-20261104/STATUS.md` (2026-11-28T16:21Z).

## Fix — 2026-11-28 — Twilio cost source failed every sync with `too_large` (PATCHES #25): pulls split their window (`d4a507a44f`); Noovoleum PR 158 staged

Found when the owner added Twilio as a cost source on Noovoleum (connection sealed 17:07:25Z, label "Noovoleum",
credential accepted by Twilio). The first sync at 17:12:29Z failed (`cost_sources.last_error` "Twilio's usage records for this window
take more than 20 pages.", `last_error_reason` `too_large`) and the service then held the source for 24 hours
(`TOO_LARGE_HOLD_MS`: a too-large pull would fail and bill again), so no later tick ran: `next_attempt_at`
2026-11-29T17:12:29Z, `consecutive_failures` 1, no watermark, no backfill, no `cost_daily` row.
(First written here as "failed every sync"; that was wrong — one failure, then the hold.)

Cause: a new source's first pull is a settle from the previous month's first day to yesterday (two months,
`sync-plan.ts`), and `TwilioCostProvider` read any window with one usage-records query capped at 20 pages
(`MAX_PULL_PAGES`, sized for "a month of every category"). The account has more daily records than that over two
months. With the watermark never set, each retry would have planned the same pull again.

Fix `d4a507a44f`: a pull splits its window into usage queries of at most 31 days (`MAX_QUERY_DAYS`); the page cap
applies per query and `too_large` names the days. One new scene: a 58-day window yields two queries and the rows
of both months.

Gap closed `db6f9b5b02`: the fork gates ran no cost provider test (their backend suites are `services/org`,
Cloudflare analytics, warehouse, alerts uptime, status pages), so PATCHES #22–#25 were only ever checked by hand.
`gates.yml` now runs `bun run --cwd packages/backend test src/services/cost` (41 files, 471 tests).
`1f382ec2b9` corrects the new scene's expectation (its records carried no description, so rows were named by the
raw category); the two queries it asserts were right from the first run.

- Gates: https://github.com/NevrLabs/maple/actions/runs/46189886291 green at `d4a507a44f` (the image source);
  https://github.com/NevrLabs/maple/actions/runs/46190554777 red at `db6f9b5b02` only on that scene's expectation;
  https://github.com/NevrLabs/maple/actions/runs/46190965058 green at `1f382ec2b9` (headSha equal to the branch
  head; cost suite 41 files / 471 tests; web 131 files). Nothing above `d4a507a44f` is an image input.
- Images: https://github.com/NevrLabs/maple/actions/runs/46189941480 from `d4a507a4`, multi-arch — selfhost
  `60dcd5c3…`, web `-noovoleum` `aaa0da1c…`, collector `e418b7d5…`, ingest `13c0e5cc…`. `noovoleum-images`
  `f31e7a6134` moves the workflow's default source to `d4a507a44f` (recipe unchanged; `build-images.sh` has no
  drift since `662edd9f`).
- Range `662edd9f..d4a507a44f`: this fix, its test and the Atlas review follow-up `747add1edd` (web copy and
  tests). No migration (nothing under `packages/db`, the backend migrations or the selfhost ClickHouse
  migrations), so PG stays 241 and CH 76; nothing to rehearse.
- Noovoleum: infra-deploy-docker #158 (head `014e1688`, all 4 checks green, CLEAN) pins the ten image lines and
  the three `COMMIT_SHA` values to `d4a507a4`; all four images pulled by digest on the host. **Staged, not
  merged: the deploy go is the owner's.** The hold outlives the deploy: the row's `next_attempt_at` 17:12:29Z stands, so the first pull in two
  queries runs then at the latest (earlier only if the hold is lifted), then twelve months of history one
  month per tick.
- CT130: not part of this bump (no Twilio source there); `d4a507a44f` rides its next bump.

## Deploy — 2026-11-29T02:04Z — Twilio cost window split `d4a507a4` on Noovoleum (owner go, PR 158 merged after green checks)

DECISION OF RECORD 2026-11-29T02:02:43Z: Raisal, this thread (T3 Code, Maple sync thread): "merge and deploy it",
answering "Reply go to merge PR 158 and deploy Noovoleum". Pre-merge: main unchanged since #157 (`75b54e4`), PR head
`014e1688` contains it, CLEAN, 4 checks green on that head, no other PR mid-change on the Maple stack (#149 idle
since 11-26), no alert window in the Noovoleum ledger; recreate announcement answered by the supervisor thread
02:03:27Z (no window open, proceed).

Status: **COMPLETE — merged, deployed and accepted 2026-11-29T02:07Z; the Twilio source itself is not yet proven:
Maple holds it until 17:12:29Z.**

- Merged 02:03:59Z (squash `174f2e451d`); deploy.yml run
  https://github.com/noovoleum/infra-deploy-docker/actions/runs/46214037703 success (headSha equal to the merge SHA).
- Komodo recreated the stack 02:05:27–31Z (web, migrate = 0 migrations, electric-sync, status, ch-retention, api,
  alerting, otel-collector, ingest, scraper); the first read at 02:05:25Z caught the recreate mid-flight (containers
  `created`, one Komodo rename leftover), the second at 02:07:04Z shows all running, restarts 0, every image equal to
  its `d4a507a4` pin, no leftover. postgres, electric, proxy, guard, cloudflared and backup untouched (up 10 days).
- PG 241, CH 76, `migrate-gate: PASS`, error-level 0 on every service, freshness 7–17 s.
- Twilio source row after the deploy: unchanged — `last_error_reason` `too_large`, `consecutive_failures` 1,
  `next_attempt_at` 2026-11-29T17:12:29Z (the 24-hour hold a too-large pull sets). There is no retry-now control
  in the UI or API. Proof of the fix on the real account is the first pull after that time (or after the owner
  clears the hold): `watermark_date` set, `last_error` empty, `cost_daily` rows for provider `twilio`.

## Run 17 — 2026-11-29 — upstream 01a97f25a7 → e3804dd874

Status: **COMPLETE — merged, gated (GitHub Actions), pushed.** Branch `selfhost-homelab-up-20261129`;
merge and gated head `a8a0a1ca3c76e22d1f374043c60bec968bae9364` (first parent
`74539ace0951a544b72fca07ff2dba03d7d90954`, the selfhost tip = run 16 close + the #18 round-3 and #25 fixes, last
gated `1f382ec2b9` with two docs commits above it; second parent
`e3804dd8747cb0536e88867376d5df245017acdc`). Not deployed.

- Incoming range: 9 commits, 150 files (+61.2k/−1.0k): Google Cloud Security Command Center findings in the
  Security Center (#3096: `cloud_security_findings`/`cloud_security_service_states` gain `provider` and
  `aws_connection_id`/`gcp_connector_id`, a `gcp_security` lane on the `2-59/5` cron, a public Pub/Sub push
  receiver `GcpSecurityEventsRouter` as a raw route), `@maple-dev/vite` `mapleLocal()` and the source-map upload
  plugin (#3097/#3043), alerting Worker source maps at prd deploy (#3098), WAL segment upload only when the export
  is behind (#3093), the no-card trial's Autumn customer email (#3092), release versioning (#3044, #3099:
  `@maple/sourcemaps` gets a version; cli, effect-sdk, alchemy-maple, vite and landing manifests), the landing
  lightbox (#3094) and a Workers-tracing guide (#3101). `packages/auth` drops the unused `makeGetCustomerData`
  export together with its `AuthService` use (nothing in `apps/selfhost` referenced it). Two new PG migrations:
  `20261128125537_cloud_security_providers` (drops and re-adds two foreign keys, three columns on each of the two
  tables, a backfill `UPDATE` of `aws_connection_id` from `connection_id` where null, one unique index) and
  `20261128125547_gcp_connector_security` (`security_enabled boolean not null default false`: additive). No
  ClickHouse migration.
- Mirror: fork `main` fast-forwarded `01a97f25a7f91eb86d45bde9958a692aabbc149c` →
  `e3804dd8747cb0536e88867376d5df245017acdc`; read back on origin.
- Merge `a8a0a1ca3c` (separate worktree; the main checkout's uncommitted postgres-integration work untouched):
  auto-merged, 0 conflicts, no markers. Overlap with the fork delta = 5 files, every fork-added line present after
  the merge: `runtime/http-graph.ts` keeps `HttpMongodbCostLive`/`HttpTwilioCostLive` beside the new
  `GcpSecurityEventsRouter`; `runtime/service-graph.ts` keeps #24's
  `SourcesService.layer.pipe(Layer.provide(WarehouseQueryService.layer))` and the two cost connection layers
  beside `GcpSecurityEventsService.layer`; `route/search.ts` keeps `oidc_error`, `dead` and the
  `InfraProxmoxSearch`/`InfraAtlasSearch`/`InfraPostgresSearch` schemas beside upstream's new `provider` param on
  `SecurityCloudSearch`; `packages/primitives/src/index.ts` keeps the four fork push platforms beside the new
  `GcpLocation`; `bun.lock` = upstream's lock + the fork's `apps/selfhost` workspace block.
- Survival sweep (`01a97f25a7` → `74539ace09`): 5 overlap files, zero MISSING lines, no missing files.
- Wire surfaces: `packages/auth` only removes an unused export (session format untouched); nothing touches
  `packages/backend/src/platform/{Env,bindings}.ts`, `apps/api/src/worker/bindings.ts`,
  `apps/electric-sync/src/config.ts`, `apps/status` or `apps/selfhost`. The two new GCP security services take
  `Database`, `Env`, `OrganizationFeatureFlagsService`, `CloudSecurityStore` and `GooglePushTokens`, all already in
  the selfhost ports; the push receiver is a raw route like `AwsEventsRouter` (no port). The new `gcp_security`
  lane rides the existing `2-59/5 * * * *` cron, which #19's matcher already fires (`cron.test.ts` green).
  `packageManager`/`mise.toml` stay bun 1.4.5 and `build-images.sh` already bundles on `oven/bun:1.4.5-slim`.
- Route table regenerated on the MacBook (`~/ci/maple-gates/regen-17/`, head asserted == the merge; a first
  attempt exited 127 on an unexpanded `~` and ran nothing, kept in the ledger): 715 routes, the same ordered
  (method, path, id) rows as the committed table — only oxfmt wrapping differs; not committed.
- Gates: fork Actions accepted the dispatch. Green run
  https://github.com/NevrLabs/maple/actions/runs/46214933351 at `a8a0a1ca3c`, dispatch headSha equal to the
  branch head (queue time and the completed run). SDK, Docker-free bundles, eight typechecks and all suites
  green: QE integrations 512; backend org/Cloudflare 608 passed / 1 skipped; warehouse 235 passed / 540 skipped;
  cost 471; domain status 69; status-page 118; backend uptime/status 162; scraper 14; selfhost 77; packaged status
  2; web 1593 (131 files).
- bun.lock: the run's regenerated lock (artifact `bun-lock`, bun 1.4.5) is byte-identical to the committed merged
  lock (`eea1082aa32b2505cf8d8fbf07cdba84110664767effffb699991e8f0d4f36e8`), as the MacBook's install was
  ("no changes"); no lock commit.
- Deploy notes (owner gate): one additive PG migration and one that swaps two foreign keys and backfills a column
  on the cloud-security tables (only rows of an AWS security connection are rewritten); no CH migration.

## Fix — 2026-11-29 — Twilio cost read every charge as a credit (PATCHES #25): positive prices (`ec2907e747`); review open

The owner asked to force the fetch ("force a data fetch", this thread). The Noovoleum source's 24 h `too_large`
hold was lifted with one guarded UPDATE (`cost_sources` id `11258880-…`: `next_attempt_at` 17:12:29Z → NULL at
08:34:52Z, read back; Noovoleum ledger has the decision and the row). The 08:37:09Z `cost_sync` tick pulled and
succeeded with the window split (watermark 2026-11-28, backfill 2026-08-01, no error) and stored 120 rows, every
one a charge-less marker row (`CloudService` '', 0 cost), the shape Cloudflare's charge-less days carry: the write
path was fine, the pull had found no charge.

Cause: `normalize.ts` read a charge as a negative price (the Message/Call resource convention) and dropped
`price >= 0`. Twilio's Usage Records API reports a charge as a positive price (its docs example: `calleridlookups`
`"price": "2192.84855"`; Twilio's usage blog prints `$22.70`), so every real charge was discarded.

Fix `ec2907e747` (on the line, above run 17's docs): a zero price stays "usage it does not bill"; any other price
is stored with its sign (positive charge, negative credit, so a day nets what Twilio billed). The fake answers
positive prices; the normalize scene covers a credit row. Downstream readers already take signed cost
(`cost.ts` orders by `costSize = greatest(cost, -cost)` since #22; `toCostDailyRow` passes it through).
PATCHES #25 text corrected. No migration, env, compose or route change; only the `alerting` image's bundle changes.

- Gates: https://github.com/NevrLabs/maple/actions/runs/46244597812 green at `ec2907e747` (headSha == branch
  head): cost 471; QE integrations 512; backend org/Cloudflare 608 passed / 1 skipped; warehouse 235 passed /
  540 skipped; domain status 69; status-page 118; backend uptime/status 162; scraper 14; selfhost 77; packaged
  status 2; web 1593 (131 files). bun.lock byte-identical; no lock commit.
- Independent review: **OPEN** — four dispatches produced no review. `hermes` / `custom:9router:opus` failed
  admission twice (`admitted_turn_failed`), `titles9router` / Claude Opus 5.5 is over its API quota until
  2026-12-01 00:00Z, and `hermes` / `custom:9router:gpt` returned leaked reasoning and an OpenAI policy flag
  instead of findings. Not deployed; the deploy go is the owner's, with this gap stated.
- After a deploy: the row's `backfill_date` (2026-08-01) and `watermark_date` (2026-11-28) mark those months as
  pulled, so the stored charge-less days need a re-pull (reset `backfill_date`, or remove and re-add the source);
  the head's open days re-pull on their own. Proof = named Twilio rows with non-zero cost, then a comparison
  with the Twilio console's usage page.

## Run 18 — 2026-11-30 — upstream e3804dd874 → b7c21d538d

Status: **COMPLETE — merged, gated (GitHub Actions), pushed.** Branch `selfhost-homelab-up-20261130`;
merge `8bf3e99766bb0fbbebb95448b03d8dc41f66d858` (first parent `e78f96e5e37bc838d3c61760243935bd845d48ee`,
the run-17 docs over the #25 sign fix `ec2907e747` gated green; second parent
`b7c21d538dabb37024239ee0ea39b1be6874014b`); gated head = branch head `f9575e96001f35b027769521de40158038780bb3`
(the merge plus the regenerated route table, below). Not deployed.

- Incoming range: 46 commits, 1113 files (+184.8k/−7.1k): cloud cost by telemetry service (#3117, the
  `cost_service_links` table and three internal routes) and Cloudflare charge zones (#3120), one owner for the
  investigation and error-issue state machines (#3147), query result caches keyed on the reader's data scope
  (#3142), unused warehouse queries removed (#3141), pending-dialog write-answer guards across web
  (#3116/#3133/#3136), `/mcp` and chat served on api's hostname by zone route (#3145), sandbox clone waits
  keyed by ref (#3132), alert delivery claims and monotonic stamps (#3109/#3129), status-page incident
  transition guards (#3114), WAL owner fencing (#3134), org-erasure claim (#3113), VCS installation event
  ordering (#3115), design-system polish (#3137), landing docs and framework guides (#3102–#3107), the
  onboarding agent-run poll (#3154). Manifest changes are scripts and export maps only (cli bench script,
  domain and infra exports, local-server test list): no dependency change, `bun.lock` untouched upstream.
  Six PG migrations: `20261129105258_org_erasure_claim` (column), `20261129105342_vcs_install_status_changed_at`
  (column plus a backfill `UPDATE` of that new column from `updated_at`), `20261129112028_cost_service_links`
  (new table, unique index), `20261129150345_merge_erasure_vcs_cost_links` (the empty join of the three
  branches), `20261129161947_pull_request_provider_updated_at` (column), `20261129174922_sso_domain_owned`
  (column). No ClickHouse migration.
- Mirror: fork `main` fast-forwarded `e3804dd8747cb0536e88867376d5df245017acdc` →
  `b7c21d538dabb37024239ee0ea39b1be6874014b`; read back on origin.
- Merge `8bf3e99766` (separate worktree; the main checkout's uncommitted postgres-integration work untouched):
  auto-merged, 0 conflicts, no markers; no fork-touched file deleted or renamed upstream. Survival sweep
  (`e3804dd874` → `e78f96e5e`): 21 overlap files, zero MISSING lines. `http-graph.ts` keeps
  `HttpMongodbCostLive`/`HttpTwilioCostLive`; `service-graph.ts` keeps #24's
  `SourcesService.layer.pipe(Layer.provide(WarehouseQueryService.layer))` and the two cost connection layers;
  `route/search.ts` keeps `oidc_error`, `dead` and the three `Infra*Search` schemas beside upstream's new
  `service` cost param; `packages/primitives/src/index.ts` keeps the four fork push platforms beside the new
  `CostServiceLinkId`; `packages/domain/src/cost.ts` keeps `"mongodb"`/`"twilio"` in `CostProvider` beside the
  service-link types, and every `satisfies Record<CostProvider, …>` map (web `providers.ts`,
  `view-add-source.ts`, `view.ts`; backend `CostSyncService.ts`, `sync-plan.ts`) still carries both fork
  providers; `status-page.ts` keeps #11 beside upstream's new `incidentTransitionIssue`;
  `WarehouseQueryService.ts` keeps #1's `selfhostWrite` beside upstream's `effectiveDataScope` refactor of the
  read-scope helper (the write route is untouched); `queries/cost.ts` keeps #22's `costSize` ordering;
  `view-sidebar.ts`/`view-menus.ts` keep `selfhostIdentity` beside upstream's avatar kit change.
- Wire surfaces: nothing touches `packages/auth`, `packages/backend/src/platform/{Env,bindings}.ts`,
  `apps/electric-sync/src/config.ts`, `apps/status` or `apps/selfhost`. `apps/api/src/worker/ai-forward.ts`
  moves its path predicate to `@maple/infra/ai-routes` (the same five path shapes; the fork runs no
  forwarder). No new env, binding, startup refusal, `packageManager`/`mise.toml` or compose change.
- Route table regenerated on the MacBook (`~/ci/maple-gates/regen-18/`, ledger `head=` asserted == the merge,
  `bun install` "no changes"): 719 routes against 715 — new `costServiceLinks.{put,list,remove}` and
  `onboardingAgentRun.latest`; the other rows identical and in the same order. Landed oxfmt-formatted as
  `f9575e9600`, a follow-up commit on the merge (5 insertions, 1 deletion).
- Gates: fork Actions accepted both dispatches. Merge SHA green at
  https://github.com/NevrLabs/maple/actions/runs/46338819649 (`8bf3e99766`); gated head green at
  https://github.com/NevrLabs/maple/actions/runs/46339251827 (`f9575e9600`), headSha equal to the branch head
  at dispatch time and on the completed run. SDK, Docker-free bundles, eight typechecks and all suites green:
  QE integrations 512; backend org/Cloudflare 621 passed / 1 skipped; warehouse 238 passed / 539 skipped; cost
  478; domain status 71; status-page 118; backend uptime/status 170; scraper 14; selfhost 77; packaged status
  2; web 1613 (132 files). Against run 17 every difference is upstream's new tests (+13 org, +3 warehouse,
  +7 cost, +2 domain status, +8 uptime/status, +20 web in one more file).
- bun.lock: the gated run's artifact (bun 1.4.5) is byte-identical to the committed lock
  (`eea1082aa32b2505cf8d8fbf07cdba84110664767effffb699991e8f0d4f36e8`), as the MacBook's install was; no lock
  commit.
- Deploy notes (owner gate): one new PG table, four additive columns, one backfill of a new column only
  (`vcs_installations.status_changed_at` from `updated_at`) and one empty join migration; no CH migration. The
  `ec2907e747` independent-review gap recorded above still stands for this line.

## Review — 2026-11-30 — Twilio sign fix `ec2907e747` (PATCHES #25): independent review SHIP, follow-up `57032169d8`

The review gap recorded under the `ec2907e747` fix is closed. Dispatches: `hermes` / `custom:9router:fable`
failed admission once (`admitted_turn_failed`); `titles9router` / Claude Sonnet 5.5 refused with the account's
usage limit ("regain access on 2026-12-01 at 00:00 UTC", so that provider is out until then); `hermes` /
`custom:9router:glm` (a child with no shared context) completed the review. **Verdict: SHIP**, findings:

- should-fix — `normalize.ts` stored Twilio's `price_unit` verbatim, and the Usage Records API documents it in
  lowercase ("such as `usd`, `eur`, and `jpy`"); `CostCurrency` is `/^[A-Z]{3}$/` and every read matches
  `Currency` exactly, so the charges this fix lets through would have landed outside the USD totals. Fixed in
  `57032169d8`: the currency is stored uppercased like every other provider; the fake and the normalize fixture
  answer `usd`, the existing `USD` expectations prove the mapping. Live check (Noovoleum `cost_daily`, read-only):
  394 `twilio` rows, all the charge-less day markers (`Currency` empty, 0) and no non-zero row, so nothing was
  ever stored under `usd`; no cleanup.
- should-fix (this log's re-pull note) — resetting `backfill_date` alone waits for the next head pull
  (`loadDue` gates on `last_synced_at` 23 h old); `watermark_date` must not be reset alone (the first-pull
  settle keeps `backfill_date` at the old floor, so Aug–Sep never re-pull). Proof tightened: non-zero `twilio`
  rows with `Date <= 2026-10-31` re-ingested after the deploy, no remaining charge-less markers for `twilio`
  over 2026-08-01..2026-11-25 at the newest `IngestedAt`, `Currency = 'USD'`, and
  `maple.cost.twilio.records` > 0 for the re-pull. Simpler: remove the source on the Cloud Cost page and
  re-add it after the deploy (a new source = a fresh 12-month backfill; the old source's rows leave the org's
  reads with its `cost_sources` row).
- nit — a `null` or blank `price` is dropped as unbilled rather than failing the pull; unreachable with
  Twilio's documented shapes; left as is.
- Objection kept: that the 08:37Z pull contained charges is inferred from the API docs, not observed (the
  tick's `maple.cost.twilio.records` was not quoted); the proof above includes that count.

Gates: https://github.com/NevrLabs/maple/actions/runs/46429128026 green at `57032169d8` (headSha == branch
head): eight typechecks; QE integrations 512; backend org/Cloudflare 621 passed / 1 skipped; warehouse 238
passed / 539 skipped; cost 478; domain status 71; status-page 118; backend uptime/status 170; scraper 14;
selfhost 77; packaged status 2; web 1613 (132 files). bun.lock byte-identical (`eea1082aa…`), no lock commit.
The deploy candidate for run 18 is now `57032169d8` (run 18 + this follow-up); the docs commits above it
change no image input. Not deployed.

## Deploy — run 18 — CT130 + Noovoleum (owner go)

DECISION OF RECORD 2026-11-30T18:13:25Z: Raisal, this thread (T3 Code, Maple sync thread): "go", answering "Reply go = CT130 +
Noovoleum" and "do you accept LOG-01 at 8?" (sent after the run-18 report, the `ec2907e747` review record and the
`57032169d8` follow-up). Scope: NevrLabs/maple `selfhost-homelab-up-20261130` @ gated head `57032169d8fc1afad84f4ba1d17a2d2027fda28c` (run 18 merge
`8bf3e99766` + route table `f9575e9600` + the Twilio `price_unit` follow-up; gates run 46429128026 green at that SHA;
the docs commits above it change no image input). Covers, per stack: image build and transfer, live PG migrations
241 -> 249 (eight files from runs 17 and 18: one empty join, four additive columns, one new table with its unique
index, run 17's foreign-key swap and `aws_connection_id` backfill on the cloud-security tables, run 18's
`vcs_installations.status_changed_at` backfill), CH 76 -> 76 (no migration), backups and rehearsal, bounded
recreate. CT130: api, alerting, scraper, electric-sync, migrate and web -> `up-57032169`; preflight read 02:58Z
Setup Health 36/10 with the accepted IDs and LOG-01 grown 6 -> 8 (traefik, ingest, crucix, documenso, grafana,
kaneo-dev-api, stellarc-api, hermes-gateway: fleet senders, not the candidate), accepted by this go; post-cutover
acceptance keeps LOG-01 <= 8. Noovoleum: infra-deploy-docker PR pinning the four images to the fork CI build of
`57032169d8`, merged after green checks and the recreate announcement. Stays separate: destructive DB restore,
CT130 status (`status-07818b05`), ingest and collector (`up-593f6100`), the `twilio-exporter` profile, PATCHES #21
compose/retention files.

## Deploy — run 18 on CT130 (owner go, decision above) — COMPLETE 2026-11-30T18:30Z; Noovoleum in progress

CT130 api, alerting, scraper, electric-sync, migrate and web run `up-57032169` (selfhost
sha256:033c0b67d58781c96ca35abf21fd58c23809b7747c01cd040925c124182f4f57, web
sha256:ca367c711e582a317aaf754907b08dae17d0248af374fb8d39e1f491d5a9b5b1; MacBook `mi-up.sh` from a checkout at
`57032169d8`, bun 1.4.5, colima linux/amd64, ledger `~/ci/maple-images/up-57032169`, webcheck green; the
Mac's gate checkout and docker images had been wiped by a disk cleanup during the day, so the checkout was
re-created and `bun install` ran again). Streamed MacBook → talos → CT130 in 69 s; compressed archive sha256
`ea232bb3cf3f0de4a9d5cf3b8aca6b10f1f5477a9506d9e67009874cac4d606d` equal at both ends; loaded IDs equal the
builder's. Replaces `up-d60089d8` (api set) and `up-662edd9f` (web); status `status-07818b05`, ingest and
collector `up-593f6100`, postgres/electric/proxy/cloudflared keep their images and StartedAt (ingest restarted by
the cutover as designed). Writers stopped 18:29:14–18:30:08Z.

- Preflight: the 02:58Z read (36/10, LOG-01 grown 6 → 8) was accepted by the go; the pre-cutover reads
  18:26:47Z and 18:27:48Z were 36/10 with the accepted IDs and LOG-01 back at 6 (traefik and ingest left the
  list), STAT-04 2; pre-cutover manifest equal to the prep manifest; health 200.
- Backups: PBS `ct/130/2026-11-30T18:22:08Z` (12.17 GB, vzdump_rc=0, incremental) + quiesced `pg_dump -Fc` in
  `/opt/maple/backups/run18-57032169-20261130T181909Z/` (`compose.override.pre-run18.yaml`, `override.diff` = six
  image pins, cutover/rehearse/verify scripts and ledgers beside it).
- PG rehearsal on CT130 (scratch `postgres:17-alpine` from a hot dump sha256 `4411887b…`): 241 → 249, 158 public
  tables, exactly the eight run-17/18 migrations. Live `migrate`: the same eight, "0 migrations and 0 features
  applied" for ClickHouse; CH ledger 76/76.
- Acceptance 18:31–18:34Z: recreated services on `up-57032169` with IDs equal to the builder's; restarts 0;
  health 200; `GET /v2/onboarding/agent_run/latest`, `PUT`/`DELETE /internal/cost/service-links` and
  `DELETE /internal/cost/twilio` answer 401 (control 404); web bundle 2 Zitadel / 0 Noovoleum SSO / 2 LAN-ingest /
  3 `costServiceLinks` chunks; api 0 errors; Setup Health 18:32:53Z and 18:33:55Z 36/10 with the accepted IDs,
  LOG-01 6, STAT-04 2; incidents since the cutover 0; deliveries 1 resolve ("Maple LAN", the stop window) and 1
  renotify (the pre-open fxcluster memory incident); ingest 0 `Collector forwarding failed`.
- Observed, not acted on: alerting logs `Alert rule claim lost mid-evaluation` every tick for the rule
  "Anomaly detection" (`e7637b05…`). Pre-existing, not this deploy: its `alert_rule_states` rows were last written
  2026-11-19T10:13:05Z. Mechanism: the rule's `updated_at` (10:13:49.431917) carries microsecond precision while
  `upsertStatesUnderClaim` fences on `updated_at = <ms-truncated claim.ruleUpdatedAt>` (`AlertsService.ts:954`,
  upstream #1552), so the state upsert is fenced out every tick since that edit. Every other rule evaluates
  fresh. Upstream fix candidate (owner gate); the anomaly rule has effectively been frozen for 11 days.
- Rollback (images only; migrations forward-only): restore `compose.override.pre-run18.yaml` from the backup
  dir, then `docker compose up -d --no-deps --pull never --force-recreate api alerting scraper electric-sync
  migrate web`.
- Not applied: `twilio-exporter` compose service, PATCHES #21 compose/retention files, ingest/collector images.

## Deploy — run 18 on Noovoleum (owner go, decision above) — COMPLETE 2026-11-30T18:49Z

Both stacks of the decision of record now run `selfhost-homelab-up-20261130` @ `57032169d8`.

- Range `d4a507a4..57032169d8`: run 17 (upstream `01a97f25a7` → `e3804dd874`), run 18 (`e3804dd874` →
  `b7c21d538d`), the Twilio charge-sign fix `ec2907e747` and the `price_unit` follow-up. Secrets: `SecretBox`,
  `Crypto` and `secret-slots` unchanged (no reseal); no `MODIFY TTL` in the range; the fork's `compose.yaml`
  unchanged (no new env or mount); no ClickHouse migration.
- Images: fork CI run https://github.com/NevrLabs/maple/actions/runs/46482357573 (push on `noovoleum-images`
  `0448a3bcc6`, which only moves the default source; `build-images.sh` has no drift since `d4a507a44f`), 13 jobs
  green incl. the arm64 smoke. Index digests: selfhost `1cb5e8cd…`, web `-noovoleum` `a871d55a…`, collector
  `d6233d6e…`, ingest `91b1b8d6…`. `/app` of the published selfhost equals the recipe's `--outfile` set
  (`twilio.js` included); all four pulled by digest on the host anonymously (4–5 s each).
- Rehearsal on the MacBook (`rehearse-57032169.sh`, the pinned selfhost digest, the fresh post-#158 dump
  `maple-backups/20261130T184106Z` whose PG ledger read 241): PG 241 → 249 with `migrate_rc=0`, restore rc 0,
  every ciphertext slot keeps its envelope counts (v2/v3 only, 0 legacy); CH 26.8.8 under the stack's `telemetry`
  policy: ledger 76 → 76, `apply_rc=0`, `migrate-gate: PASS`, `retention-assert ok tiering.sql (10 tables)`,
  0 tables off the policy.
- Pre-merge: baseline acceptance 18:39Z (all images == `d4a507a4` pins, restarts 0, PG 241, CH 76; alerting's
  pre-existing error class 8 per 20 min). PR infra-deploy-docker #159 (head `872502258c`): ten image pins, three
  `COMMIT_SHA`, header comment; local validate mirror green; Validate Configuration and Fleet inventory green,
  CodeRabbit neutral, main unchanged since #158, no other PR mid-change on the stack; the recreate announcement
  was answered by the supervisor thread at 18:47:34Z ("no window is open; proceed on green checks"). Merged
  18:48:02Z (squash `fd959efc567f501718dbcb423cc81774192f260d`); deploy.yml run
  https://github.com/noovoleum/infra-deploy-docker/actions/runs/46488265991 (headSha == the merge; the three
  ucollect-internal-prod legs success).
- Komodo recreated 18:49:13–18:49:17Z (init-dirs, migrate, ch-retention, electric-sync, status, web, api,
  alerting, otel-collector, ingest, scraper); postgres, electric, proxy, guard, cloudflared and backup untouched.
- Acceptance (SSM) 18:49:49Z and 18:54:09Z: clone `fd959ef`; every running image == its `57032169` pin;
  restarts 0; PG 249, CH 76; `migrate` exit 0 ("0 migrations and 0 features applied"), `migrate-gate: PASS`;
  `ch-retention` readback ok; secret-related 0; error-level 0 except alerting 2 per 20 min = the pre-existing
  class (`WarehouseQueryService.executeSql failed` + `Alert rule evaluation failed`, 8 per 20 min before);
  freshness 16–70 s. `twilio-exporter` stays off. Rollback: revert of `fd959ef` (migrations forward-only).
- Twilio source on Noovoleum: unchanged (`last_synced_at` 07:37Z, watermark 2026-11-29, backfill 2025-11-01), its
  stored days charge-less under the old rule. Next: remove the source on the Cloud Cost page and re-add it (a new
  source = a fresh 12-month backfill); proof = non-zero `twilio` rows with `Currency = 'USD'`.
- Observed, not acted on: container `maple-backup-run-770eb2e2db5c` (a one-shot backup from the 2026-11-27
  rehearsal) is still up since 2026-11-27T15:08Z — a deletion candidate for the owner (Kaneo ticket).

### Out-of-band patch — PATCHES #27, the alert state fence at the driver's timestamp precision — 2026-11-30 — GATED, REVIEW PENDING, NOT DEPLOYED

- Trigger: the run-18 CT130 acceptance finding (the `Anomaly detection` rule `e7637b05-1f16-495b-82f5-1cf3bbddae9a`
  writing no state since 2026-11-19); owner's "go" on the fork fix.
- Diagnosis (CT130, read-only psql): the rule's `updated_at` is `2026-11-19 10:13:49.431917+00` (microseconds, from a
  raw-SQL edit); `updated_at = to_timestamp(1795083229.431)` is false, `date_trunc('milliseconds', updated_at) =
  to_timestamp(...)` true. 4 of N rules carry a microsecond `updated_at` (3 disabled uptime rules + this one);
  `alert_rule_claims` rows with microsecond `last_scheduled_at`: 0. `upsertStatesUnderClaim` (upstream #1552)
  compares both columns to the claim's millisecond value with `=`, so the flush is fenced out every tick
  ("claim lost mid-evaluation", reason "edited after this tick loaded it").
- Fix: `packages/backend/src/services/alerts/AlertsService.ts` — both fence comparisons read the same value as
  the same millisecond (`>= ms - 1 ms AND < ms + 1 ms`; holds whether the driver floors or rounds). Test
  `AlertsService.claim-fence.test.ts` (microsecond `updated_at`; claim touched mid-evaluation), added to the
  gates' status-page-tier step. PATCHES #27.
- Commits on `selfhost-homelab-up-20261130`: `22eb9550c1` (fix) + `361887e3ef` (one indentation line).
- Proof: RED on the unfixed tree (2 failed: `expected null to not equal null`, `expected false to be true`),
  GREEN with the fix — MacBook checkout, four alert suites 69/69; backend typecheck (tsrs) clean. Fork gates
  https://github.com/NevrLabs/maple/actions/runs/46492607066 green at `361887e3ef` (headSha verified);
  bun-lock artifact identical (`eea1082aa32b2505…`).
- Upstream candidate: `pr/alert-claim-fence-precision` = upstream/main `5020728877` + the two generic files
  (`bae0cd47648be5dc8ca2d73c434fa23de7ec882b`), frozen-lockfile install + the same four suites 69/69 on the
  MacBook. NOT filed (owner gate). upstream/main is 21 commits past the run-18 freeze `b7c21d538d` (alerts
  #3166 touched `AlertsService.ts`; the patch applied cleanly) — the next sync run takes that range.
- Review gate: BLOCKED — the T3 orchestration transport is down in this session (`delegate_task` failed four
  times with `_StdioChildExited`, no ACP fallback configured). No deploy before an independent review.
- Housekeeping: Kaneo IT-78 (to-do, medium, related IT-65) — `maple-backup-run-770eb2e2db5c` is not an idle
  leftover: a 2026-11-27 `compose run` one-off whose entrypoint + cmd concatenate to `sh /backup.sh sh
  /backup.sh --once`, so it runs the daily loop beside `maple-backup-1` (second S3 prefix per day; its
  2026-11-29 run FAILED). Removal command and verification are on the ticket.

### Deploy — PATCHES #27 (alert state fence) — decision of record 2026-11-30T23:19Z

- Owner, verbatim: "okay continue. reset it. make full use of swe-2.1" — scope read as: the independent
  review on SWE-2.1 (`acpRegistry_devin` / `swe-2-1-medium`), then the deploy of the gated fix
  (`361887e3ef`): CT130 `alerting` on a new selfhost image, Noovoleum through the image pin PR; and the
  Twilio cost source reset below. Deploy still waits for the review verdict.
- Twilio reset (Noovoleum prod, `cost_sources` id `11258880-e4dc-4e1d-867e-f0f5e9dab381`, org `default`):
  guarded transaction 23:15:16Z — `UPDATE 1`: `watermark_date`, `backfill_date`, `last_synced_at`,
  `last_settled_at` → NULL (the "new source" state; guards: id, provider, org, enabled, the exact old
  frontiers 2026-11-29 / 2025-11-01, `requests_count` 0, no lease, no failures). CT130 has no Twilio source.
  First pull 23:17:05Z (the new-source settle): 2026-10-01 → 2026-11-29, 66 `USD` rows, $241.75 effective
  (11-29 $3.42, 11-28 $3.995, 11-27 $4.205 …); frontiers now watermark 2026-11-29, backfill 2026-10-01.
  Backfill step 2025-11-01 → 2026-09-30 follows on the next claim (verified below when it lands).
- Images: CT130 selfhost `up-361887e3` building on the MacBook (ledger `~/ci/maple-images/up-361887e3`);
  Noovoleum images run https://github.com/NevrLabs/maple/actions/runs/46535570550 (`selfhost-images.yml`
  dispatched with `source=361887e3ef…` on `noovoleum-images`; `build-images.sh` unchanged since `57032169d8`).

### Deploy — PATCHES #27 (alert state fence) on CT130 and Noovoleum — COMPLETE 2026-11-30T23:49Z

- Review gate: SWE-2.1 (`acpRegistry_devin` / `swe-2-1-medium`) on `361887e3ef` — **SHIP**, three nits, no
  objection. (1) the ±1 ms window also accepts the millisecond before the decoded one; the driver truncates
  (`@effect/sql-pg` 4.1.7 binary decoding, `Date.parse`), so the exact form is the decoded millisecond —
  applied as `date_trunc('milliseconds', <col>) = ${ms}::timestamptz` (the idiom `UptimeMonitorsService.ts:1388`
  already uses) on the upstream candidate `pr/alert-claim-fence-precision` (`0c559925ee13`, 6 files / 128 tests
  green on upstream/main `5020728877` incl. the uptime suites); the fork line keeps the gated window form (verdict
  SHIP; identical for forward-moving edits) until upstream's version merges and the next sync takes it over.
  (2) PATCHES #27 live-verification wording fixed (`dd2aefe73e90`). (3) Leftover, same class, narrow:
  `AlertsService.ts:6317` query-limit slowdown fence compares `updatedAt` exactly — a microsecond-edited rule may
  not get `slowedIntervalMinutes` applied after repeated query-limit failures; not fixed here (second upstream
  candidate). Other exact-timestamp fences listed by the review are lease-style (conservative on mismatch).
- CT130 (homelab): `maple-selfhost:up-361887e3` built on the MacBook (ledger `~/ci/maple-images/up-361887e3`,
  image `sha256:f087f2f9e99b9f829957303d9797fd8a29e32776b06895469738dce190777770`), streamed MacBook → talos →
  CT130 (archive sha256 `4d4f3a3272a9…` equal both ends), bundle grep `interval '1 millisecond'` ×4 in
  `/app/alerting.js`. Alerting-only rollout 23:30:24–23:30:37Z (`ct130-alerting-cutover.sh`: one override line,
  backup dir `/opt/maple/backups/run27-361887e3-20261130T232053Z`, every other container's StartedAt unchanged,
  no migration, no writer stop). Proof: the "Anomaly detection" rule (`e7637b05-…`), silent since 2026-11-19, wrote
  `alert_rule_states.last_evaluated_at` 2026-11-30 23:31:00Z — 23 s after the restart — and the new container logs
  0 `claim lost mid-evaluation`. Rollback: `compose.override.pre-alerting.yaml` + recreate alerting.
- Noovoleum (company stack): images run https://github.com/NevrLabs/maple/actions/runs/46535570550 green
  (`selfhost-images.yml` dispatched with `source=361887e3ef…` on `noovoleum-images`); selfhost index digest
  `e01e39262a913aafc38596b9c292684339d9326438ca4a4e115cac35e5e0303b` read on the host after the tag pull,
  bundle grep ×4. PR infra-deploy-docker #160 (head `bcda52dd41be`): 7 selfhost pins + `x-app-env`/twilio-exporter
  `COMMIT_SHA`; web, collector, ingest stay at `57032169`. CodeRabbit caught that bumping ingest's `COMMIT_SHA`
  would have recreated ingest outside the guard protocol with a revision it does not run — reverted in
  `bcda52dd41be` (ingest untouched). Checks green; supervisor thread 23:34:43Z "no window is open; merge on green
  checks". Merged 23:44Z (squash `aa545245e9c3bf3f61046350cb4cfd3543e1951f`); deploy.yml run
  https://github.com/noovoleum/infra-deploy-docker/actions/runs/46539212286 success (headSha == the merge).
- Noovoleum acceptance (SSM 23:46–23:50Z): clone `aa54524`; init-dirs, migrate, ch-retention, electric-sync,
  status, api, alerting, scraper recreated 23:45:09–13Z on `361887e3` (running image == pin, restarts 0);
  ingest, otel-collector, web untouched (started 18:49Z); postgres, electric, proxy, guard, cloudflared, backup
  untouched. `migrate` exit 0 ("0 migrations and 0 features applied"), `migrate-gate: PASS`, ch-retention
  readback ok; PG 249, CH 76; secret-related 0; error-level 0 except alerting 2 per 20 min = the pre-existing
  class (`WarehouseQueryService.executeSql failed` + `Alert rule evaluation failed`); freshness 9–21 s;
  0 `claim lost mid-evaluation`. Blast radius there: 0 of 40 rules carry a microsecond `updated_at` (the fix is
  preventive on this stack). Rollback: revert of `aa545245` (no migrations).
- Twilio cost source (Noovoleum): the full re-pull finished by 23:19Z — 487 `USD` rows, $6,057.70 for
  2025-11-01 → 2026-11-29 (Nov 2025 $1,538.03, Dec $868.25, Jan 2026 $1,380.53, …, Nov 2026 $110.14); frontiers
  back to normal (watermark 2026-11-29, backfill 2025-11-01, no error).
- Acceptance script lesson: `maple-noov-accept.sh` must run as a file (`bash /tmp/x.sh < /dev/null`), never via
  `bash -s` from a heredoc — its `docker exec -i` consumes the rest of the script from stdin and the run ends after
  the PG ledger line. Template `templates/ct130-alerting-cutover.sh` added (single-service rollout).

## Run 19 — 2026-12-01 — upstream b7c21d538d → 0e6a625a72

Status: **COMPLETE — merged, gated (GitHub Actions), pushed.** Branch `selfhost-homelab-up-20261201`;
merge `4c5fe9b0c318c744248cfdb411d40d9caac3bd40` (first parent `03f5a778a00eb5d84239191ef7e572eaa9570d82`
= the run-18 branch tip: run 18 + the #25 follow-up `57032169d8` + #27 `22eb9550c1`/`361887e3ef` + docs;
second parent `0e6a625a720e1f50d043c32448698b3ef39385ed`); gated head = branch head
`608ccb8a7011e4a4223cbca6dd0dead7278f13a0` (the merge plus the regenerated route table). Not deployed.

- Incoming range: 27 commits, 914 files (+15.6k/−9.8k): alert delivery claims (#3166 double sends and
  stranded pages; #3176 a send stops when its claim lapses, TLA+ model check in CI), stricter Effect lint
  rules (#3175: `typeof X.Type`, TaggedError, orDie, yield in loops), hub-page header/frame/design-system
  polish (#3160, #3162–#3165, #3167), one `LogSource` for the logs page (#3171), span-name search in the
  traces toolbar (#3168), org members read through the API for every role (#3152), session grants as `null` =
  unknown with a transport retry (#3146), MCP fixes (#3153–#3157), span-metrics rollup edges and deterministic
  env fingerprints (#3143), service-map overlay skipped without a Cloudflare connection (#3151), ingest
  billing-decision TTL (#3170), cli-login and ios region follow-ups (#3150/#3169), package versions (#3119),
  Bun 1.4.5 base images and Docker layer cache (#3181/#3182), Airflow doc (#3178), unused tool folders
  removed (#3174). Manifest changes: root `package.json` gains dev dependency `everystate 0.4.4` and a
  `tla:check` script; `@effect/tsgo >=0.74.0` in `lib/oxlint-config`; version bumps only (cli 0.6.2,
  alchemy-maple 0.8.2, browser, browser-session, effect-sdk, sdk-core, vite). `packageManager`/`mise.toml`
  unchanged (bun 1.4.5), so `build-images.sh`'s `oven/bun` pin stands. No PG or ClickHouse migration.
- Mirror: fork `main` fast-forwarded `b7c21d538dabb37024239ee0ea39b1be6874014b` →
  `0e6a625a720e1f50d043c32448698b3ef39385ed`; read back on origin.
- Merge `4c5fe9b0c3` (separate worktree; the main checkout's uncommitted work untouched): 2 conflicts, both
  PATCHES #5 beside an upstream restructure, resolved hunk by hunk (no whole-file side picks):
  - `apps/web/src/data/session-tenant.ts` — upstream split `readGrants` into `sessionGrantsOf(read)` →
    `readSessionGrants` (`null` = not yet known) → `readGrants`. The viewer rule moved INTO `sessionGrantsOf`
    (`isViewerSession() ? [] : session.permissions`), so every caller gets it, including upstream's three new
    `readSessionGrants` consumers (`page/kit/session-grants.ts`, `page/cost/command.ts`,
    `alerts/destination/linear-fields.ts`); a viewer reads as "no grants, known", never `null`.
  - `apps/web/src/page/dashboards/list/view.ts` — upstream's `title`/`description` header and the
    `hasRows`-gated Create button kept; the viewer gate stays around `actions(h, model, reason, hasRows)`.
- Survival sweep (`b7c21d538d` → `03f5a778a0e`): 25 overlap files; the only MISSING lines are the two #5 lines
  above, re-expressed in the new shapes. Every other fork-added line on the overlap is present post-merge,
  #27's four `interval '1 millisecond'` state fences in `AlertsService.ts` included (upstream's #3166/#3176
  touch only the delivery-claim path; the fork keeps the gated window form, upstream has no fence fix). No
  fork-touched file deleted or renamed upstream.
- Wire surfaces: `packages/auth/src/index.ts` is a type-alias style change only (`typeof X.Type`), no claim or
  key change; `apps/status/src/handler.ts` rewrites `resolveTarget` from a loop to a recursion with the same
  lookup order, `ports.ts`/`storage.ts` untouched; `apps/status/src/worker.ts` and
  `apps/electric-sync/src/worker.ts` carry lint comments only; `packages/backend/src/platform/chat-sessions.ts`
  belongs to `apps/ai` (the fork runs no forwarder). Nothing touches `Env.ts`, `bindings.ts`,
  `apps/electric-sync/src/config.ts`, `apps/api/src/worker` or `apps/selfhost`. No new env, binding, startup
  refusal or compose change.
- Route table regenerated on the MacBook (`~/ci/maple-gates/regen-19/`, the standing checkout `src` as the
  persistent regen checkout was wiped in the 2026-11-30 disk cleanup; ledger `head=` asserted == the merge,
  `bun install` +1 package `everystate`): 720 routes against 719 — new `GET /internal/roles/members`
  (`roles.directory`); the other rows identical and in the same order (`scripts/route-table-rows.py`). Landed
  oxfmt-formatted as `608ccb8a70`, a follow-up commit on the merge (2 insertions, 1 deletion).
- Gates: fork Actions accepted the dispatch, green at https://github.com/NevrLabs/maple/actions/runs/46558902087
  (`608ccb8a70`, headSha == the branch head at dispatch and on the completed run). SDK build, Docker-free
  bundles, eight typechecks and all suites green: QE integrations 512; backend org/Cloudflare 621 passed /
  1 skipped; warehouse 238 passed / 545 skipped; cost 478; domain status 71; status-page 118; backend
  uptime/status 172; scraper 14; selfhost 77; packaged status 2; web 1616 (133 files). Against run 18 every
  difference is upstream's new tests (+6 skipped warehouse e2e, +2 uptime/status, +3 web in one more file).
- bun.lock: the gated run's artifact (bun 1.4.5) is byte-identical to the committed merged lock
  (`37da8bc1599756a7d55d8432be7daf5ad85a731d4cc938323c74493c778d18a6`), as the MacBook's install was; no lock
  commit.
- Deploy notes (owner gate): no migration, no env change; one new dev dependency (build-time only).

## Run 20 — 2026-12-02 — upstream 0e6a625a72 → ab65c72088

Status: **COMPLETE — merged, gated (GitHub Actions), pushed.** Branch `selfhost-homelab-up-20261202`;
merge `df98496a221a59ee7a181b7f59f2c00e721556e4` (first parent `4b2effd90ed880e4dc6b4d671d7e6f65629fc3b3`
= the run-19 branch tip: gated head `608ccb8a70` + docs; second parent
`ab65c72088fa8df51a0f86251cb9ceaa64c4b5b5`); gated head = branch head
`5bd66adf0509b0c125daa896b56eac3378688d2f` (the merge + the regenerated route table `e049c4ca76` + two
mechanical typecheck fixes). Not deployed.

- Incoming range: 33 commits, 1725 paths (+104.5k/−19.8k): Effect UI phase 0/1 (#3223, #3226: native
  page islands, kit, HTML parity, codemod, lint rules), `exactOptionalPropertyTypes` on in every
  workspace (#3215 and the per-package fixes #3193–#3210), `noImplicitReturns`/`noImplicitOverride`
  (#3192), per-signal and per-source retention (#3058: CH migration 0077, PG `storage_billing`, the
  new `/v2/retention` routes), RetentionDays and cloudSecurity rollouts ended (#3185, #3216), alert
  delivery and ingest keep pages through partial failures (#3184, #3186), local-server, sandbox,
  clickhouse-cli, chat-bot and ai run on Effect (#3200–#3213), lib/landing/ops scripts under a CI
  typecheck (#3196), collector exporterhelper bump (#3183). Manifests: version bumps in cli, browser,
  browser-session, effect-sdk, sdk-core, views, `@effect/tsgo` in `lib/oxlint-config`; `packageManager`
  and `mise.toml` unchanged (bun 1.4.5), so `build-images.sh`'s `oven/bun` pin stands.
- Mirror: fork `main` fast-forwarded `0e6a625a720e1f50d043c32448698b3ef39385ed` →
  `ab65c72088fa8df51a0f86251cb9ceaa64c4b5b5`; read back on origin.
- Merge `df98496a22` (separate worktree; the main checkout's uncommitted work untouched): 1 conflict,
  resolved hunk by hunk (no whole-file side picks): `packages/query-engine/src/ch/queries/cost.ts` —
  #22's "either sign (a credit is a negative cost)" doc comment kept beside upstream's `| undefined`
  on the two optional `CostBreakdownOpts` properties (`costSize` ordering untouched).
- Survival sweep (`0e6a625a72` → `4b2effd90e`): 29 overlap files, zero MISSING lines, no
  MISSING-FILE; no fork-touched file deleted or renamed upstream.
- Wire surfaces: `packages/auth/src/index.ts` (Clerk option objects spread only when defined),
  `packages/backend/src/platform/bindings.ts` (`QueueProducer.sendBatch` message type),
  `apps/status/src/worker.ts` (`domain` prop) and `apps/scraper/src/TimedHttpClient.ts` are
  `exactOptionalPropertyTypes` rewrites with no claim, key, port or route change;
  `apps/status/src/{ports,handler,storage}.ts`, `Env.ts`, `apps/electric-sync/src/config.ts`,
  `apps/api/src/worker/bindings.ts` and `apps/selfhost` are untouched. No new env, binding, startup
  refusal or compose change.
- Typecheck fallout, caught on the MacBook before the first dispatch (upstream's new flags apply to
  fork-only files too; typechecks are the gate step that covers them). Two, both mechanical, in
  `5bd66adf05`: `page/infra-integrations/proxmox/data.ts` `assembleStorage` returned `local.push()`'s
  number on one path and nothing on the other (TS7030) — the local-store branch now pushes and
  returns; `native/island.test.ts` (upstream's new Effect UI suite) built an `Integrations` literal
  without the fork's `proxmox`/`atlas`/`postgres` flags (TS2739) — listed as `null` in the input and
  the expectation. The gate's web merge surfaces now also run `src/native` and
  `src/page/infra-integrations` (the proxmox scene beside atlas). The other seven typechecks were
  clean at the merge SHA.
- Route table regenerated on the MacBook (`~/ci/maple-gates/regen-20/`, the standing checkout `src`,
  ledger `head=` asserted == the merge; `bun install` added nothing): 723 routes against 720 — new
  `GET /v2/retention` (`retention.retrieve`), `PATCH /v2/retention` (`retention.update`),
  `PATCH /v2/retention/sources/:id` (`retention.updateSource`); the other 720 rows identical and in
  the same order (`scripts/route-table-rows.py`). Landed oxfmt-formatted as `e049c4ca76`.
- Gates: fork Actions accepted the dispatch, green at https://github.com/NevrLabs/maple/actions/runs/46767311028
  (`5bd66adf05`, headSha == the branch head at dispatch and on the completed run; 2026-12-01T23:11Z →
  23:19Z). SDK build, Docker-free bundles, eight typechecks and all suites green: QE integrations
  512; backend org/Cloudflare 621 passed / 1 skipped; warehouse 238 passed / 545 skipped; cost 478;
  domain status 71; status-page 118; backend uptime/status 172; scraper 14; selfhost 77; packaged
  status 2; web 2360 (200 files — up from run 19's 1616/133 only because of the widened list). Every
  other count equals run 19.
- bun.lock: the gated run's artifact (bun 1.4.5) is byte-identical to the committed merged lock
  (`2eca3273cd176fff7d84185910f5b27c8a91e1e11e602c68d6eec34c2909032a`), as the MacBook's install was; no
  lock commit.
- Deploy notes (owner gate): PG migration `20261201122032_storage_billing` is additive (two tables,
  two indexes, a GRANT to the `maple_ingest` role that `20261119122005_ingest_gateway_role` already
  created on both deployments). CH migration 0077 (`requiredForIngest: false`) adds `RetentionDays` /
  `EventsRetentionDays` columns to the span projections and `product_events`, recreates 11 views (a
  span inserted while one is dropped never reaches that target) and needs the `SYSTEM MERGES` grant
  for the `trace_index` / `trace_facets_hourly` sorting-key change; its only TTL statement is
  `trace_facets_hourly` (`least(RetentionDays, 30)`), which PATCHES #21 does not cover — none of
  #21's raw or 13 rollup tables is recreated or re-TTL'd, so no `ch-retention` rerun. Self-managed
  inserts never stamp the new columns (`SELF_MANAGED_INSERT_OMITTED_COLUMNS`), so every row keeps one
  period. No env change.

## Review — 2026-12-02 — run 19/20 fork-side delta (`5bd66adf05`): independent review SHIP, follow-up `70b4bda48f`

Owner go to deploy arrived 2026-12-02 in the Maple sync thread ("go deploy it then"), naming no target;
read-only prep first, review dispatched before any cutover. Model `acpRegistry_devin` / `swe-2-1-medium`
(read-only, detached worktree at the SHA; brief = the fork-side commits only: run-19 merge `4c5fe9b0c3`
resolutions, route tables, run-20 merge `df98496a22` resolution, `5bd66adf05`). **Verdict: SHIP**, two findings,
both fixed in `70b4bda48f`:

- should-fix — `apps/web/src/native/context.ts`: upstream's new native recommendation page (Effect UI, run 20)
  took `requiresSession` from `isClerkAuthEnabled` alone, so a selfhost viewer (no Clerk) held every permission
  and saw Apply/Dismiss/Reopen enabled (the gate still answered 403; the route table classifies none of the
  three writes as viewer reads). Now `isClerkAuthEnabled || isViewerSession()`: a viewer's context requires the
  session and the grants query reads it as no grants; operators and admins keep the no-session path.
- nit — `apps/web/src/data/session-tenant.ts`: the run-19 viewer rule sat inside the successful-read map, so a
  viewer whose session read failed after its retries read as `null` (unknown). The rule now short-circuits
  before the read (`Effect.suspend`, the token read per run): a viewer is `[]`, known, with no session request.
- Leftover (pre-existing at the deployed SHA, unchanged, not a regression of these runs): upstream's wider
  `isClerkAuthEnabled ? sessionGrants : Policy.allPermissions` pattern outside the native page — e.g. the cost
  page never dispatches its grants command off Clerk, so a selfhost viewer keeps `Policy.allPermissions` there
  (writes still 403). Candidate for a later fork patch, alongside the recorded viewer -> analyst mapping.
- Checked without finding: the three new `readSessionGrants` consumers (kit, Linear, cost) read a viewer as a
  known `[]`; the dashboards-list resolution (viewer: header actions replaced, row controls permission-gated);
  the `5bd66adf05` fixups; the route table (723 unique rows, +`GET /internal/roles/members` and the three
  `/v2/retention` rows since the deployed `57032169d8`, every viewer-allowlisted id present); `costSize`.
- Tests, each the only case exercising its rule (both red on the unfixed sources, green with the fix; MacBook
  ledger `~/ci/maple-gates/fix20` at `5bd66adf05` + the patch): `native/context.test.ts` (viewer ->
  `requiresSession`, operator and `org:admin` -> not), `session-tenant.test.ts` (a viewer is `[]` with zero
  session reads). Web typecheck clean; `src/native src/data src/page/alerts/hub src/page/cost
  src/page/dashboards/list src/page/settings src/shell` green.
- Gates: `selfhost gates` green at https://github.com/NevrLabs/maple/actions/runs/46792247345
  (`70b4bda48f`, headSha == the branch head at dispatch and on the completed run). Same counts as run 20
  everywhere; web 2363 (201 files: +`context.test.ts`). bun.lock artifact byte-identical to the committed lock
  (`2eca3273…`); no lock commit.
- Deploy candidate is therefore `selfhost-homelab-up-20261202` @ `70b4bda48f5928b547cbd7d77e44c57fcb1ad518`
  (`up-70b4bda4`): the fix changes the web bundle, so `5bd66adf05` is evidence only.

## Deploy — run 20 — CT130 + Noovoleum (owner go)

DECISION OF RECORD 2026-12-02T02:22:14Z: Raisal, this thread (T3 Code, Maple sync thread): "just go for both", answering
"Reply go = CT130 + Noovoleum, or go CT130 = homelab only" (sent after the run-20 report and again after the
review follow-up). Scope: NevrLabs/maple `selfhost-homelab-up-20261202` @ gated head
`70b4bda48f5928b547cbd7d77e44c57fcb1ad518` (run 20 merge `df98496a22` + route table `e049c4ca76` + typecheck fixes
`5bd66adf05` + review follow-up `70b4bda48f`; gates runs 46767311028 and 46792247345 green at those SHAs; the docs
commits above change no image input). It contains run 19 and run 20 (upstream `b7c21d538d` → `ab65c72088`, 60
commits) on top of the deployed `57032169d8` (+ alerting-only `361887e3ef`, contained in the line). Covers, per
stack: image build and transfer, live PG migrations 249 → 250 (`storage_billing`: two tables, two indexes, a GRANT
to the existing `maple_ingest` role), CH 76 → 77 (0077: `RetentionDays`/`EventsRetentionDays` columns on the span
projections and `product_events`, 11 views recreated, `SYSTEM MERGES` on `trace_index`/`trace_facets_hourly`; no raw
or rollup table recreated and no PATCHES #21 table touched), backups and rehearsal, bounded recreate. CT130: api,
alerting, scraper, electric-sync, migrate and web → `up-70b4bda4`; preflight read 01:26Z Setup Health 37/9 with the
accepted IDs and no count growth (CFG-ATTR-01 8, ING-01 2, LOG-01 8 = ceiling, LOG-02 1, RES-02 44, RES-04 52,
RES-05 52, TRC-01 1, STAT-04 2); post-cutover acceptance keeps those ceilings, no new ID. Noovoleum: fork CI images
for `70b4bda48f` (`noovoleum-images`), rehearsed on a fresh dump, infra-deploy-docker PR pinning the images, merged
after green checks and the recreate announcement. Stays separate: destructive DB restore, CT130 status
(`status-07818b05`), ingest and collector (`up-593f6100`), the `twilio-exporter` profile, PATCHES #21
compose/retention files.

## Deploy — 2026-12-02T05:34Z — run 20 on Noovoleum (owner go, decision above) — COMPLETE

- Fork CI images (`selfhost-images.yml`, `noovoleum-images` default source → `70b4bda48f`, `77e28b40e8`; no recipe
  drift in `build-images.sh` since `57032169d8`): index digests `maple-selfhost:70b4bda4`
  `sha256:e4bd8b26803f1c5d83260cbca52f3f8107ea9f1918f75bb9cf10c2128eb37ead`, `maple-web:70b4bda4-noovoleum`
  `sha256:d9b0277caebdde3c3606f80ae4af9746f28a41944a8e026eca22964878d088e9`, `maple-ingest:70b4bda4`
  `sha256:c851317bc91bc72c9dfbe9e30282ba818a599ad340a6f822788dcff246f9a938` (amd64 + arm64 each; `/app` carries
  api/alerting/electric-sync/twilio/scraper/status.js, db/scripts/migrate.js, ch/cli.js).
- **Leftover — collector image build broken on the fork CI (and in `build-images.sh collector`):** upstream #3183
  bumped `go.opentelemetry.io/collector/exporter/exporterhelper` past the fork's v0.151.0 builder modules
  (`otel/builder-config.yaml`, PATCHES #7/#10): `undefined: queue.PersistRequestContextOnRead` in
  `xexporterhelper@v0.151.0` and the ottl `pprofile.FromAttributeIndices` arity. Both stacks keep their current
  collector images (`up-593f6100` on CT130, `57032169` on Noovoleum, inputs unchanged). Fix = align the builder and
  its processor modules with the new exporterhelper before any collector bump. The failed build also skipped every
  `merge` job, so nothing was published; `b1b3426dce` makes the merge matrix run unless cancelled (an image with too
  few digests still fails its own job; the arm64 smoke still needs the full set and was skipped this run).
- Rehearsal on the fresh dump `20261202T025802Z` (14.9 MB, SHA256SUMS OK on talos and the MacBook) with the exact
  digests (`~/ci/maple-noov/rehearse-70b4bda4.sh`, stack files `stk3`, unchanged since #160): PG restore 0, ledger
  249 → 250, `migrate_rc=0`, every secret slot v2/v3; CH 26.8.8.8 ledger seeded 76 → 77, `apply_rc=0`,
  `migrate-gate: PASS`, `retention-assert ok tiering.sql (10 tables)`, 0 tables off the telemetry policy.
  `trace_facets_hourly` is 30 days there today (0077 keeps 30); `maple_admin` holds `SYSTEM MERGES`.
- PR https://github.com/noovoleum/infra-deploy-docker/pull/162 (head `168831f8f3c`): selfhost ×7, web and ingest
  → `70b4bda4` (ingest inputs changed: Dockerfile + `storage_ledger.rs`; its own `COMMIT_SHA` moves, CodeRabbit
  "no actionable comments"); collector stays `57032169`. Checks green on that head; supervisor thread 05:28:42Z
  "no window is open; merge on green checks". Squash-merged 05:34:38Z as `94a9f180747e8938430b300665635907f8d42546`;
  `deploy.yml` run https://github.com/noovoleum/infra-deploy-docker/actions/runs/46818121338 success at that SHA.
- Acceptance (`scripts/maple-noov-accept.sh` over SSM): 05:36:35Z — clone `94a9f18`, api/alerting/scraper/
  electric-sync/status/web/ingest recreated 05:35:46–56Z on the pinned images, restarts 0, migrate exit 0
  ("1 migrations and 0 features applied", `migrate-gate: PASS`), ch-retention applied with the 10-table assert,
  PG 250, CH 77, error classes 0/0, freshness ≤ 37 s; 05:40:10Z — same, alerting error-level 2 of the pre-existing
  `executeSql` / `Alert rule evaluation failed` TIMEOUT class (baseline 8/20 min), freshness ≤ 63 s. New routes
  `GET|PATCH /v2/retention` answer 401 (control 404). `ingest_storage_ledger` stays empty by design: the gateway
  records it only with the Autumn tracker configured (`storage_ledger_enabled = autumn_tracker.is_some()`).
- Untouched: postgres, electric, proxy, cloudflared, guard, backup, collector; the `twilio-exporter` profile stays
  off. Rollback = revert #162 (migrations forward-only, additive). Worktree `~/work/idd-maple-run20` removed.

DECISION OF RECORD 2026-12-02T10:24:25Z: Raisal, this thread: "yes, go for it", answering the 02:44Z hold question ("Accept RES-02 44→45,
RES-04/05 52→53 for this rollout?"). Accepted ceilings for this rollout: RES-02 ≤ 45, RES-04 ≤ 53, RES-05 ≤ 53, LOG-01 ≤ 8, ING-01 ≤ 2,
STAT-04 ≤ 2, CFG-ATTR-01 ≤ 8, LOG-02 ≤ 1, TRC-01 flickers (the 11-11 baseline ID set; no new ID). Pre-cutover read 10:23:09Z
37/9: RES-02 44, RES-04 52, RES-05 52 (the +1 service left the audit window, as the recipe predicts for senders that enter and
leave it), CFG-ATTR-01 8, ING-01 2, LOG-01 8, LOG-02 1, TRC-01 1, STAT-04 2. Containers unchanged since the 02:31Z prep; the
override still pins the old images; staged `cutover20.sh`/`verify20.sh` byte-identical. Cutover next.

## Deploy — 2026-12-02T10:24Z — run 20 on CT130 (owner go, decisions above) — COMPLETE

Both stacks now run `selfhost-homelab-up-20261202` @ `70b4bda48f5928b547cbd7d77e44c57fcb1ad518`.

- Images: MacBook `mi-up.sh` from `~/ci/maple-gates/src` at that SHA (bun 1.4.5, colima linux/amd64, ledger
  `~/ci/maple-images/up-70b4bda4`, `DONE`, webcheck: Zitadel label + LAN ingest URL, no Noovoleum SSO, Atlas strings):
  `maple-selfhost:up-70b4bda4` `sha256:5db33ba5a3c51498baf519d9524f785ee2e57f7b53118dc54a2a1bf305c1d26b`,
  `maple-web:up-70b4bda4` `sha256:f5fbcdcf96c8afd6bb07d2260250bbd48667a564c4514c7276e0a05ba818ab67`. Streamed with the
  send/receive templates (attempt 1 read an empty stream because the receive-side ssh carried `-n`; kept as
  `archive.attempt1-empty.sha256`); archive sha256 `a35a94bee1726e4e27351ad826f5fff63ce130ede7f8b74473781e9bb2e6f570`
  equal at both ends; loaded IDs == builder.
- Restore points: PBS `ct/130/2026-12-02T02:36:46Z` (12.5 GB, `vzdump_rc=0`, before the cutover) + quiesced
  `pg_dump` in `/opt/maple/backups/run20-70b4bda4-20261202T023105Z/` (`quiesced-pre-run20.dump` + sha256;
  `compose.override.pre-run20.yaml`, prep/rehearse/ch-rehearse/cutover/verify scripts and ledgers beside it).
- Rehearsals: PG 249 → 250 on a scratch PG17 from the hot dump (`6cc5bbd6…`; "Applied
  20261201122032_storage_billing", 160 tables). CH 0077 in the scratch database `maple_rehearsal_0077_run20`
  (ledger `~/.local/share/terminus/maple-ch-rehearse/run20/rehearse.ledger` on talos; empty-structure clone of the
  12 tables, 45 statements with the two conditional kinds resolved by the runner's probes — on the live shape both
  `drop-unkeyed-column` steps plan nothing —, a copied real trace row populated `trace_index`/`service_map_*` with
  `RetentionDays = 30`, `trace_facets_hourly` TTL `least(RetentionDays, 30)`, 11 views, scratch dropped, live ledger
  unchanged at 76). Attempts 1–2 stopped in the harness (a `SELECT *` copy after `ADD COLUMN`, a readback query),
  not in the migration.
- Preflight: reads 01:26Z 37/9, 02:42/02:44Z 38/8 (RES-02/04/05 +1 → hold, accepted by the owner 10:24Z), 10:23Z
  37/9 with RES-02 44 / RES-04 52 / RES-05 52 and every other ID at its accepted count.
- Cutover (`cutover20.sh`, detached; `T0 = 10:24:31Z`): images asserted, 6 pins rewritten (`up-57032169` ×4,
  `up-361887e3` alerting, web), writers stopped 10:24:31Z, quiesced dump 10:24:43Z, `migrate` 10:24:45–10:25:06Z
  ("Applied 20261201122032_storage_billing"; CH `apply 77`; "1 migrations and 0 features applied"), recreate
  10:25:06–10:25:20Z, ingest started 10:25:20Z (≈49 s of writer downtime), `DONE 10:25:42Z`.
- Verify (10:26:17Z): api/alerting/scraper/electric-sync/web on `up-70b4bda4` with the builder's IDs; status,
  ingest, collector, postgres, electric, proxy, cloudflared keep image, ID and StartedAt (ingest restarted as
  designed); restarts 0 everywhere except status' pre-existing 2; PG 250 (+1 row); live CH ledger 77, both sorting
  keys carry `RetentionDays`, 11/11 views, no scratch database left. Route probes `GET /v2/retention`,
  `PATCH /v2/retention`, `PATCH /v2/retention/sources/x`, `GET /internal/roles/members` and the earlier ones 401
  (control 404). Web bundle: Zitadel ×2, no Noovoleum SSO, LAN ingest ×2. api and alerting: 0 ERROR/WARN in the
  first 6 min, 17 alerting ticks completed, ingest 0 forwarding failures. Since `T0`: 0 error incidents, 0 error
  deliveries, 1 successful `alert_delivery_events` row (10:26:01Z, post-restart notification).
- Setup Health post: 10:27:00Z and 10:29:53Z 37/9, IDs and counts identical to the 10:23Z read (within the accepted
  ceilings, no new ID).
- Rollback: `cp /opt/maple/backups/run20-70b4bda4-20261202T023105Z/compose.override.pre-run20.yaml /opt/maple/compose.override.yaml`
  then `docker compose up -d --no-deps --pull never --force-recreate api alerting scraper electric-sync migrate web`;
  migrations forward-only (both additive). Not applied, by standing decision: status (`status-07818b05`), ingest and
  collector (`up-593f6100`), the `twilio-exporter` profile, PATCHES #21 compose/retention files.

## Feature — 2026-12-02 — host figures beside the percents (PATCHES #28), `selfhost-host-metrics-abs`: SHIP, gated `a4d7317e06`; not merged, not deployed

Owner ask (Maple sync thread, 2026-12-02): "A lot of infra/host metrics doesn't show actual CPU and memory use and
instead only show memory/cpu %. We want direct numbers to show too." Scope of the thread: source + gates + review;
merge and deployment stay the owner's. Branch `selfhost-host-metrics-abs` (PR #1, draft) carries three commits on
`927009e075`: `f132e1d3c0` feat, `eb1f65fbe7` review round 1's fixes, `a4d7317e06` round 2's two nits.

**What a reader sees** (percentages kept): hosts list "CPU 94% 7.52 / 8 cores", "MEM 62% 9.9 GB / 16.0 GB"; host
detail rail "1.04 / 4 cores", "3.8 GB / 8.0 GB" under the percent; overview findings "CPU 94% (7.52 / 8 cores),
memory 62% (9.9 GB / 16.0 GB), disk 41%"; Proxmox node cards "CPU 30% 2.37 / 8 cores", "MEM 78% 35.0 GB / 45.0 GB"
(ZFS ARC left out). Units stay the kit's: `formatCores`, and 1024-based `formatBytes` labelled GB/MB (the kit writes
no GiB), the base the k8s Nodes table already uses. Below `md` the hosts list renders the meters under the host name
and hides the Usage lane and "Last seen" (both pushed the row past the table edge at 390 px); a `meterRows` group with
figures drops its bars there and the figure takes the bar's room.

**Data.** `hostAbsoluteQuery()` (`packages/query-engine/src/ch/queries/infra.ts`), left-joined into `listHostsQuery`
and `hostDetailSummaryQuery`: window averages of `system.cpu.logical.count` and `system.memory.usage` (state `used`),
read from `metrics_sum` and `metrics_gauge` (the sender's datapoint type picks the table; a metric written to both
reads the mean of the two averages, and no known sender does). The receiver sends no total and its states do not sum
to one (`cached` includes `slab_reclaimable`: 26–35 GiB on 16 GiB hosts), so `memoryTotalBytes` = used bytes ÷ the
row's used share. Live, read-only (org `default`): `talos` total 16,769,507,328 B = its `MemTotal`, and used / total =
`memoryPct` on every host that sends the metric. Cost over 1 h / 18 hosts, 3 runs each: rows_read 5,034,296 →
6,833,555, elapsed 0.33–0.51 s → 0.37–0.39 s. The subquery groups every host in the org: a page-host filter re-embeds
the page subquery in each branch (9.0 M rows_read). The three response fields are optional keys, so a web image built
with them decodes an API image built without them and shows percents only. A host that sent no figure keeps percents
only; nothing is invented (the homelab's `fxk3s-*`, `adguard` send no core count, so their rows show the memory
figure and no core figure).

**Inventory** (`apps/web/src/page/infra`, 2026-12-02): changed — hosts list, host detail rail, overview host findings,
Proxmox node cards. Unchanged: k8s Nodes list and detail (already "0.42 / 3.92 cores", "3.1 GB / 15.6 GB"; upstream
hides both columns on phones); k8s pods list/detail/peek and containers list/detail (percent-only, their rows carry
no bytes; `614db74d9f` on `selfhost-homelab-pod-memory` is the never-merged precedent); Proxmox guest rows (bytes in
the hover title only; the node-card footer still prints "0 cores" for a node without a core count, #3's code); disk
bytes on host rows; the MCP host readout; the SQL baseline `catalog.sql` (the fork's is upstream's, as for #12, #22).

**Gates.** `selfhost gates` green at each head, headSha = branch head, bun.lock artifact identical to the committed
lock: `b37d93d0f5` run 46821615478; `eb1f65fbe7` run 46866526448; `a4d7317e06` run 46873842937 (20/20,
11:42:27Z → 11:49:45Z). Web merge surfaces 220 files / 2484 tests (201 / 2363 before), query-engine infra suite 78.
`gates.yml` gained the step "Suite — query-engine host figures and infra queries (PATCHES #28)", and `src/page/infra`
joined the web merge-surfaces list. MacBook checkout at each head: typechecks of domain, query-engine, web-data, web,
ai, api, cli rc=0; oxlint 0 errors on the upstream-styled changed files, the two fork Proxmox files keeping their
pre-existing errors (103 together at base and at `eb1f65fbe7`; `view-parts.ts` alone reads 96 after `a4d7317e06`
removed lines); oxfmt clean on the upstream-styled changed files. Sabotage: the figures removed fails exactly the
new tests; the response fields made required again fails the older-API decode test; the Proxmox presence test
decided by the ARC-excluded value fails the all-ARC case.

**Review** (`delegate_task`, role review, `acpRegistry_devin` / `swe-2-1-medium`, read-only, one brief per round).
- Round 1 at `b37d93d0f5`: **HOLD**. 1 blocker — required response fields break a web-only rollout — FIXED
  `eb1f65fbe7`; 2 should-fix — "0 cores" / "0 B" on a node without capacity metrics — FIXED; 3 nit — mean of two
  table averages — DOCUMENTED in the query comment (round 2: the weighted mean is not worth the SQL); 4 nit —
  PATCHES fallback wording — FIXED; 5 nit — fixture comment's memory figure — FIXED. No public-repo violation.
- Round 2 at `eb1f65fbe7`: **SHIP**, no objections, dispositions 1–5 confirmed. 1 nit — a node whose used memory is
  all ARC showed no figure instead of a real "0 B / total" — FIXED `a4d7317e06`; 2 nit — two comments ended
  mid-sentence — FIXED in the same commit. The SHIP covers `eb1f65fbe7`; `a4d7317e06` is 4 files (+25/−10), gated
  green, not reviewed again.

**Evidence.** `~/.local/share/terminus/maple-host-metrics/{b37d93d0f5,eb1f65fbe7}/` on Terminus: README with the
binding, manifest, before/after shots (hosts table 1440/1024/390, Proxmox node cards 1440/390; exact-width device
emulation), DOM geometry probes (table scrollWidth = clientWidth at 390/640/768/1024/1440), live SQL with the
statistics blocks, gate logs, both review briefs. Shots mirrored to talos `~/deploy/maple/verify/shots/host-metrics/`.
The after shots rendered at `b37d93d0f5`, `eb1f65fbe7` and `a4d7317e06` are byte-identical. The host detail rail has
no lab entry: its figure is covered by its scene test, not by a render.

**Leftovers.** Pods and containers (rows need bytes of their own), Proxmox guest rows, the node-card footer's
"0 cores", disk bytes on host rows, the MCP host readout. Web and API images roll together for the figures: the web
alone shows percents only, the API alone changes nothing visible.

## Branch tidy + PATCHES #28 whole surface — 2026-12-03

Owner ask: "let's have it all on main. so we have 2 branch, main -> follow upstream main, selfhost -> upstream main +
changes to be able to selfhost it".

- `main` fast-forwarded to upstream `e90e67add3`. `selfhost` = the former `selfhost-homelab-up-20261202` tip
  `c949ce115e` (the images workflow moved onto it, with its PATCHES section; gates and images trigger on `selfhost`).
- 41 other branches archived as `archive/<name>` tags (each verified at its exact SHA) and deleted; none had an open
  PR. Kept while open: `pr/infra-absolute-figures` (upstream #3239) and `screens/pr-3239` (its screenshots).
- Pending: merge upstream `ab65c72088..e90e67add3` (9 commits) into `selfhost`. Not a merge but a port: #3232 moved
  the whole dashboard off Foldkit to Effect UI (`apps/web/src/native/**`; 2404 files deleted, 6436 added under
  `apps/web/src`), so every fork patch on a Foldkit page (#28's infra pages included: `page/infra/kit/format.ts`,
  `kubernetes/pod-table.ts`, `hosts/detail/view-panels.ts`, Supabase `health.ts` are all gone upstream) must be
  re-done on the native pages. `git merge-tree`: 72 conflicts (58 modify/delete, 11 content, 3 location), 7 new
  Postgres migrations. Upstream PR #3239 needed the same port: done (`644e1c57b5`, MERGEABLE, see the table above).
- Fork port inventory against upstream `8112aa7f63` (20 commits past the fork base `ab65c72088`): 154 fork-touched
  files under `apps/web/src` (54 added, 100 modified); 128 of them no longer exist upstream. By surface: Proxmox,
  Postgres and Atlas integration pages (11 each), services list (10), Kubernetes (9), hosts (7), selfhost members
  settings (4), sources kit/new (5), infra overview/kit/containers (9), Supabase (3), the shell nav/sidebar/menus/
  data (6), sign-in OIDC (4), settings tabs (5), status pages, dashboards list, cost, registry, `selfhost-session`.
  PATCHES #28's native port is the upstream PR's commit and applies as is; the rest is a multi-session port, not a
  merge. Not started.
- PATCHES #28 round 5 (whole surface, CodeRabbit round 2) and the share-of-limit fix: CT130 `up-2ab9f44e` 09:41Z then
  `up-fbcd319f` 10:55Z (api + web); Noovoleum infra-deploy-docker #167 (`3d9801d7`) and #169 (`6189e027`), selfhost
  `fbcd319f@sha256:20890fce...`, web `fbcd319f-noovoleum@sha256:dd52c6a9...`, every recreated container on the pin,
  uptime clean, infra endpoints 200.
- Review round 3 (`880c268fcc`, upstream `58d6a3baa0`): pod samples by UID, a divisor needs the share on every sample
  with usage, disk bytes need both states (a one-state scrape is no fraction), tie goes to the reading with bytes,
  host memory total per scrape, totals cache revision. Live SQL: 20/20 hosts within 0.5 pt, 78 pods 0 off. CT130
  `up-880c268f` 11:50Z (CT130 images pruned to in-use + two rollbacks: 87% -> 66% disk); Noovoleum #170
  (`7312fabb87`) selfhost `880c268f@sha256:47741303...`, web `880c268f-noovoleum@sha256:20553d66...`.

## Run 21 — 2026-12-03/04 — upstream ab65c72088 → d08e18cba4 (the dashboard moved to Effect UI)

Branch `selfhost-up-20261203`. Not a merge but a port: upstream #3232 replaced the Foldkit dashboard with Effect UI,
so every fork patch on a Foldkit page was re-done on the native page, one commit per patch. The PATCHES table at the
top of `PATCHES.md` maps each patch's old paths to the new ones.

- Merge: took upstream for every Foldkit-dead file, kept the fork's data/model readers (moved to
  `native/model/infra-integrations/<x>/`), re-applied #11's derive and #28 (upstream PR #3239's port, `644e1c57b5`).
- Ports (commits `5c07ef96a4` … `991b317722`): #4 OIDC sign-in; #5 viewer rule (`context.ts`), settings Members tab,
  viewer gating on the alerts hub and dashboards list; shell presence for the push platforms; #23/#25 cost
  providers; #26 Push rail; #14 services liveness (`dead` search param); #3/#18/#26 Proxmox, Atlas and Postgres
  pages on one shared `push-kit` shell; their `/lab/*` entries on `nativeShellLab`. `ui-lag.ts` bench dropped
  (upstream's `/lab/services` covers it). #15's rate cache was adopted upstream as `rateFormats`.
- Gates (MacBook `~/ci/sync21`): typecheck of the 7 packages 0 errors; full web suite 9476 passed / 22 failed, the 22 being
  upstream's own `cost.parity.test.ts` (fails the same way at `d08e18cba4`). Parity snapshots regenerated only for
  fork-touched surfaces and each diff explained (status-pages 99.86% = #11; three shell nav rows; cost add-source
  states; picker 29 sources). `gates.yml` web suite now runs `src/native src/lab src/route src/platform`.
- oxlint (upstream's tightened `.oxlintrc.effect.json`): 250 findings on fork-ported files. Debt, not gated.
- Postgres migrations from the deployed `880c268f`: 8, all additive (`CREATE TABLE/INDEX IF NOT EXISTS`, `ADD COLUMN
  IF NOT EXISTS`) plus one `UPDATE cloud_security_service_states SET cursor_at = NULL WHERE source = 'securityhub'`
  (a re-sync cursor reset; the fork has no Security Hub source, so it touches no rows). No ClickHouse migrations.
- Collector image: upstream #3183 bumped the exporter's `go.mod` to collector v1.70/v0.164 while `otel/builder-config.yaml`
  stays on ocb v0.151, so `Build collector` fails (it already failed on run 47098474069 at `880c268f`). The deployed
  collector (`57032169` / `up-593f6100`) does not change; the selfhost, web and ingest images build.
- Found on the CT130 cutover (`up-991b3177`, 04:10Z): the selfhost runtime did not provide upstream's new
  `RepoScanQueueProducer` port, so the API route graph failed to build and every routed path answered 503/504 (health
  stayed 200). Rolled back in ~1 min to the previous pins (migrations kept: additive), fixed in `42ce82ed4a` (a dropping
  queue, like the other undeployed consumers; `ports.test.ts` resolves it), smoke-booted the candidate api beside the live
  one on CT130 (401 on gated routes, 0 graph failures), then cut over again. Gate gap: no suite builds the API route graph
  under `selfhostPorts`; a port upstream adds is only caught at boot.
- `cost.parity.test.ts` was not upstream's: the 21 failing states differ only by the fork's MongoDB Atlas source row and
  `$552` vs `$552.0` (compact currency with the default minimum fraction digits, clamped by newer ICU). Fixed in
  `e3eb4fd8ce` (`minimumFractionDigits: 0`) and the baselines regenerated; each regenerated file equals its old one with
  the Atlas row removed. Worth upstreaming.

## Deploy — 2026-12-04 — run 21 on CT130 and Noovoleum (owner go: "ok go then, dont stop") — COMPLETE

- Gates: Actions 47281504791 green at `e3eb4fd8ce` (first fully green web suite since the Effect UI move). Images:
  47282553371, selfhost `e3eb4fd8@sha256:b7a0fea5…`, web `e3eb4fd8-noovoleum@sha256:30308246…`, ingest built (not
  pinned); collector legs fail (above).
- CT130: `up-42ce82ed` (MacBook build, stream hashes equal, IDs equal), PBS snapshot `vzdump 130` ok, rehearsal 250 -> 258,
  cutover 04:29-04:33Z (writers down ~75 s), api/alerting/scraper/electric-sync/web on `up-42ce82ed`, status/ingest/
  collector unchanged, restarts 0, Setup Health 36/10 same IDs (LOG-01 7 -> 6), 3 `traefik` incidents from the stop
  window. The run's `e3eb4fd8` is a web-only cost formatting change on top; CT130 stays on `up-42ce82ed` until the next
  rollout. Rollback: `/opt/maple/backups/sync21-991b3177-20261204T040033Z/compose.override.pre-42ce.yaml`.
- Noovoleum: infra-deploy-docker #173 (squash, head `7f0c460f`), selfhost x7 + web -> `e3eb4fd8`, ingest `70b4bda4` and
  collector `57032169` kept. Pre-deploy dump `20261204T070148Z` rehearsed on the MacBook with the pinned digest: PG 250 ->
  258, secret envelopes unchanged, CH 77 -> 77, `migrate-gate: PASS`, retention assert ok. api on the new digest at
  07:09:40Z; acceptance 07:11Z: every pin == running image, restarts 0, PG 258, `migrate-gate: PASS (no pending)`,
  ch-retention readback ok, api 0 errors, `/api/selfhost/users` 401 / control 404, the new pages in the web bundle.
  Alerting's `Dropped alert_checks audit rows` WARN is the known baseline. Pre-existing, not ours: the collector has 97
  restarts (memory limiter refusing data under its 512 MB limit) and a `backup-run-*` one-off still Up since 11-27.

## Parked — 2026-12-04 (supervisor: ticket/ledger, do not start)

- Collector image build vs upstream #3183: the exporter `go.mod` is at collector v1.70/v0.164 while
  `otel/builder-config.yaml` pins ocb v0.151, so `selfhost-images.yml` `Build collector` fails on every run. Fix: bump
  the builder config and every module to the exporter's release, or pin the exporter back; then a collector pin PR.
  Until then both stacks keep collector `57032169` / `up-593f6100`.
- 250 oxlint findings under upstream's `.oxlintrc.effect.json` on the fork-ported web files (not gated by `gates.yml`).
  Fix by rule bucket, then add lint to `gates.yml`.
- Noovoleum collector restarts (97, memory limiter, 512 MB cap): Noovoleum Kaneo IT-81 (`o8zykksfwi115uyesap7e3d3`).

## Review — 2026-12-04 — run-21 ports, independent (GLM via T3 delegate): SHIP-WITH-FIXES → fixed, CT130 redeployed

Reviewed `85faad3150` against upstream `d08e18cba4`. Fixed in `2362f1d688` + `9634b7761f`:
- #1 MAJOR: the selfhost bound `AuditEventsQueueProducer` to a dropping queue, so every audit entry was discarded
  (`maple.audit_log` held 0 rows on CT130). Unbound now: `AuditLogService` writes direct. Proven on CT130: one audited
  raw-SQL call → `audit_log` 0 → 2.
- #2 MAJOR: the viewer rule (`requiresSession` for a selfhost viewer) sat only in `toNativeContext`, which production
  does not use; the root's `pageContextOf` built the context with `isClerkAuthEnabled` alone, so a viewer held every
  permission on every grants-reading page. Both builders now read `sessionRequired()`; the sites that meant "Clerk"
  (settings ingestion key, triage availability, audit-log/billing tabs, MCP settings nav, the overview setup checklist)
  read Clerk explicitly.
- #3 MAJOR: inline schema apply dropped the claim's `runId`; it now passes it (`runClickHouseSchemaApply({ orgId, runId })`).
  The inline step's retry schedule also used `Schedule.both`/`linear`, which effect 4 lacks (caught by type-checking
  `apps/selfhost`, which `gates.yml` skips): `Schedule.max([…, recurs])`.
- #4: boot now warms both route graphs and logs a graph that fails to build. #6: no test chat fake bound. #13: README.
- Gates: Actions 47376556960 green at `9634b7761f`; `apps/selfhost` bun tests 77/77; `apps/selfhost` type-check through
  the api tsconfig 14 errors, all pre-existing (Bun globals, `as any` sites), none new.
- CT130: `up-9634b776` (smoke boot beside the live api first: 401 on gated routes, 0 graph failures), cutover
  16:49–16:51Z, migrations 258 (none new), restarts 0, health 37 pass / 9 fail after the CFG-INTEG-02 blip from the writer
  stop cleared (same IDs as the baseline, counts at or below it).
- Noovoleum: infra-deploy-docker #174 (squash, head `58f6b80c`, checks green, no window open), selfhost x7
  `9634b776@sha256:5c18dd1d…` + web `9634b776-noovoleum@sha256:9e6e96f1…`; api on the digest 17:12:29Z, restarts 0, PG 258,
  `migrate-gate: PASS`, api 0 errors, 401/404 probes; one audited raw-SQL call took `maple.audit_log` 0 → 2.
- Deferred (MINOR, not started): #5 the five rate limiters `apiPorts` binds and the selfhost does not (fail open);
  #7 push pages and liveness poll through audited raw SQL (now that audit works, ~700 rows/h per open Proxmox tab:
  move them to query-engine queries); #8 cost baselines dropped `data-starting-style` on dialogs; #9 the Proxmox lab
  fixture is the real FxCluster inventory (anonymise in the generator); #10 client IP from the first
  `x-forwarded-for` hop; #11 Proxmox guest `stopped` scope from metrics; #12 lab nits.



## Run 22 — 2026-12-06 — upstream d08e18cba4 → 9ce8182c72 (PATCHES #28 absorbed by upstream #3280)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261206`; merge
`317939883d` (parents `b88b649ed4` selfhost tip + `9ce8182c72`); gated head `0f9f228f86` (the route-table +
nav parity regen commit on top of the merge); `selfhost` fast-forwarded `b88b649ed4` → `0f9f228f86` (read back).
NOT deployed.

- Driver: standing daily probe (T3 scheduled task, 06:00 WIB). `git ls-remote`: `selfhost` `b88b649ed4` (its own
  gates green, 47389772374; the tip's #28 fix `b88b649ed4` was pushed 2026-12-05 without a SYNC-LOG line —
  reconciled here: green at its own SHA, and it is run 22's first parent), upstream/main `9ce8182c72`.
  N = `git rev-list --count d08e18cba4..9ce8182c72` = 18 commits, 1187 files (632 `apps/web/src`, 177
  `.agents/skills`, 82 `apps/local-ui`, 53 `packages/views`, 38 `packages/domain`, 35 `packages/backend`, 17
  `packages/query-engine`): material.
- Incoming range: multi-step alert flows (#3191), Effect UI interactions in traces (#3260), auth satellites
  (#3265), the onboarding connect step held until data arrives (#3276), the kit select menu replaces native
  selects (#3273), `@maple/oracle` (#3278), **#28 landed upstream as #3280** (`8595a64e48`, "#3239 + review
  fixes") with `infra_metrics_hourly` (#3274/#3275), the users analytics tab (#3272), redacted keys (#3284) and
  redaction shown in traces (#3283), product-events mailbox split (#3277), effect-sdk stream navigation (#3267).
  No `package.json` change the lock reflects beyond upstream's own (bun.lock regenerated byte-identical).
- Mirror: origin `main` fast-forwarded `e90e67add3` → `9ce8182c72`, pushed, read back.
- Merge `317939883d`: 6 content conflicts, all #28 meeting its own upstream landing. Fork delta verified first:
  on each of `packages/query-engine/src/ch/queries/infra.ts`, `infra.test.ts`,
  `packages/backend/src/queries/registry.ts`, `packages/domain/src/http/query-engine.ts` the fork's pre-#28
  content equals upstream's base, so the fork's delta there is #28 and nothing else → upstream's content taken.
  Upstream's review fixes (avg used ÷ avg share memory total; the filesystem totals under their own cache id
  `hostInfraFilesystemTotals`) supersede the fork's `b88b649ed4` take (per-scrape total, `hostInfraTimeseries`
  revision 2); both answer the same review items (an incomplete disk pair is no reading; a mount total only while
  it holds still), upstream's is the owner's reviewed version. `packages/query-engine/src/ch/index.ts`: both
  sides kept (#24 `source-presence` + upstream's `InfraTier` type export).
  `apps/web/src/native/shell/__parity__/nav-alerts-inbox.html`: upstream's taken, regenerated on the MacBook.
  PATCHES #28 shrunk to an absorbed note; contributions table updated (#3239 → #3280).
- Survival sweep (`d08e18cba4` → `b88b649ed4`, 172 overlap files): MISSING lines only #28's on the four
  superseded files (177 / 41 / 3 / 2) and the nav parity line. The sweep's MISSING on
  `containers-list/__parity__/first-of-many.html` is `grep: Argument list too long` on its 300 KB line — the file
  is byte-identical to upstream's. Every other fork line is present: #5 `sessionRequired()` in
  `native/context.ts` + `root/session.ts`; #22/#25 cost providers and #24 `SourcesService` (warehouse-provided) in
  the api service/http graphs and `apps/ai` runtime services; #3/#18/#26 nav rows, `NavSurface`, `Integrations`
  flags, `AppRoute` arms, `PUSH_SOURCE_PLATFORMS`, lab registry, routers, route search; #11 `auto-incidents`,
  #13 `AlertsService`, #12 `errors.ts` untouched beside upstream's hunks. 134 of the 172 overlap files end
  byte-identical to upstream (the fork's #28 port was upstream's #3239 content). No fork-touched file deleted or
  renamed upstream.
- Mirror-case check: upstream's new alerts-flows editor reads `requiresSession` from the page context, which the
  fork's `sessionRequired()` feeds in both builders, so a viewer holds no permission there (the `Flows` nav row
  shows to a self-hosted session the way `Security` does; the page denies).
- Ports parity (`Layer.succeed` names, `apps/api/src/worker/bindings.ts` vs `apps/selfhost/src/ports.ts`):
  `bindings.ts` unchanged in the range, no new port; the six known gaps stand (five rate limiters fail open, the
  audit queue deliberately unbound — run-21 review deferred items). Wire surfaces unchanged (`packages/auth`,
  `packages/backend/src/platform/{Env,bindings}.ts`, `apps/electric-sync/src/config.ts`). No tsconfig flag change in
  the gated workspaces; `.oxlintrc.json` adds `maple/ch-row-number` for query-engine (lint, not gated).
  `packageManager` bun 1.4.5 == `build-images.sh`'s `oven/bun:1.4.5-slim`.
- Regenerated (MacBook `~/ci/maple-gates/regen-22`, ledger `head=317939883d…`, `DONE`): route table 723 → 753
  routes (alert flows, compliance, repo-scan findings, security findings, users analytics, auth products; none
  removed; `gate.test.ts` 18/18 on the regenerated tree), oxfmt'd; `apps/ai` MCP tool descriptors byte-identical
  to `bun run mcp:tools` (the textual merge of the generated file was exact); nav parity `-u`: 1 file written,
  128/128; the 13 status-pages snapshots the merge produced byte-match their render. Typechecks ×8 green on the
  Mac before dispatch (apps/web 16 s).
- Gates — GitHub Actions `selfhost gates`, workflow_dispatch on the staging branch, green run
  https://github.com/NevrLabs/maple/actions/runs/47581946127 at `0f9f228f86` (headSha == branch head at dispatch
  and on the completed run; 23:21–23:43Z). Typechecks ×8 green; suites: query-engine infra + containers 122/122,
  chart units 3/3, query-engine-integrations 512/512 (SQL catalog baseline ✓), backend setup audit + Cloudflare
  629 passed / 1 skipped, backend warehouse 238 passed / 563 skipped (real-CH e2e, env-gated), backend cost
  478/478, domain status-page 71/71, status-page package 118/118, backend uptime alerts + claim fence +
  status-pages 173/173, scraper uptime spans 14/14, `apps/selfhost` bun 77 + 2 (status bundle), web merge
  surfaces 9520/9520 (853 files). Bundles step green.
- bun.lock: the green run's artifact byte-identical to the committed merged lock (sha256 `fa88ba82…`, same on the
  Mac's regen install) — no lock commit.
- Deploy notes (owner gate, not done): 4 PG migrations, all additive — alert flows: 4 tables, 4 columns
  (`alert_incidents.flow_id` / `flow_run_id`, `alert_rule_states.signal_since` / `signal_severity`), and two index
  swaps (`alert_incidents_open_group_idx` → partial unique `alert_incidents_rule_open_group_idx` on
  `(org_id, rule_id, group_key) WHERE status = 'open' AND flow_id IS NULL`; `alert_escalation_runs_live_incident_idx`
  → `…_incident_chain_idx`), one empty merge migration; PG ledger 258 → 262. 2 CH migrations, both new tables with
  their MVs (`infra_metrics_hourly`, TTL 90 d; `user_active_days`, TTL 400 d; the `DROP VIEW IF EXISTS` lines are
  first-run only). `ch-retention` need not rerun: no raw or rollup table is recreated or re-TTL'd (PATCHES #21).
  Decision for the owner, not changed here: `infra_metrics_hourly` keeps upstream's 90 d TTL rather than #21's
  3-year tier; #3275's host/pod/workload lists read it, so they fall back to raw metrics until the rollup has data.
- Leftovers: `gates.yml` step labels still say "(PATCHES #28)" over suites that are now upstream's own tests; the
  `Flows` nav row is visible to a selfhost viewer (as `Security` is); the two `__parity__` regen steps are not in
  the gate (a parity drift shows as a red web suite, fixed by a regen commit).

## Run 23 — 2026-12-09 — upstream 9ce8182c72 → 282f7ba99a (upstream flattened `src/native`)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261209`; merge
`9e20634673` (parents `3fa9a8cde0` selfhost tip + `282f7ba99a`); gated head `f34ad3aefd` (five follow-up
commits on top of the merge: `851022846f`, `642c1bfe59`, `6fc40c8531`, `7a26d0d6a5`, `f34ad3aefd`);
`selfhost` fast-forwarded `3fa9a8cde0` → `f34ad3aefd` (read back). NOT deployed.

- Driver: standing daily probe (T3 scheduled task). `git ls-remote`: `selfhost` `3fa9a8cde0` (PR #4
  `selfhost-perf-20261208`, on top of PRs #2/#3 `feat/selfhost-mcp`), upstream/main `282f7ba99a`.
  N = `git rev-list --count 9ce8182c72..282f7ba99a` = 57 commits, 10491 files (+313k/−5.0M, the
  deletions mostly upstream's pruned Drizzle and `__parity__` snapshots): material.
- Line reconciled before branching: PRs #2/#3 were gated on their own heads (47782105535, 47810667799);
  PR #4's head `6e47828f5c` and the tip `3fa9a8cde0` had no full gate (the catalogue row says MacBook
  targeted checks), so the gate was dispatched on `selfhost` at the tip first: green
  https://github.com/NevrLabs/maple/actions/runs/48193307623 at `3fa9a8cde0`.
- Incoming range: upstream #3330 flattened `apps/web/src/native/**` into the app root and
  `packages/views/src/ui` into `kit`, and retired the `__parity__` snapshots; #3326 split `AlertsService.ts`
  into twelve modules; #3327 split `apps/pollers` and `apps/security-audit` (security-audit writes and
  settings now live in the maple-security-audit worker); #3328 pruned the Drizzle snapshots, narrowed
  `domain/http` and extracted `@maple/query-client`; #3320/#3321/#3322/#3323 hardened and rewrote raw SQL,
  the query engine and the ClickHouse transport (secret redaction); #3337 byoc private ClickHouse; #3343
  strict `MAPLE_AUTH_MODE`; the Deployments page (#3263/#3269); ingest hardening (#3291, #3304–#3310,
  #3336); chart polish (#3349); no `package.json` change the lock reflects beyond upstream's own.
- Mirror: origin `main` fast-forwarded `9ce8182c72` → `282f7ba99a`, pushed, read back.
- Merge `9e20634673`: 129 conflicts, none resolved by a whole-file side pick.
  - 7 content: `WarehouseQueryService.ts` (#1's insert branch re-expressed inside upstream's rebuilt client,
    its `redact` threaded through the fork's insert helper); `AlertsService.ts` (upstream's decomposition
    taken; #27's millisecond fence re-applied in `alert-rule-claims.ts`, where the fence now lives, after
    reading that upstream still compares with `=`); `errors.ts` (#12: both import blocks); `context.ts`,
    `pages/alerts/hub/view.ts`, `root/shell/effects.ts` (both sides); `bun.lock` (upstream's file plus the
    fork's `apps/selfhost` workspace entries, then regenerated byte-identical).
  - 23 fork-only files git relocated out of `native/` (file-location conflicts), 96 `__parity__` snapshots
    deleted upstream and modified here (retired with upstream; no test reads them), `otel/builder-config.yaml`
    deleted upstream and kept here (the selfhost collector recipe still reads it).
  - Every fork-touched web file's relative imports were rewritten through upstream's rename map
    (`~/.hermes/cache/scratch/sync23/import_fix.py`: resolve the old specifier in the fork tip's tree, map
    the target, re-express it from the file's new place; 62 rewrites in 25 files, then 0 unresolved).
    The push-platform data and models were moved from where git's directory-rename detection parked them
    (`shell/infra-integrations/`) to upstream's provider layout, `pages/infra-integrations/model/<x>/`.
- Survival sweep (path-mapped variant of the skill's script, `sweep.py`): 335 fork-touched paths, 70
  overlap files. MISSING lines are only the rewritten import specifiers, #27's seven lines (now in
  `alert-rule-claims.ts`), #1's lines that upstream's restructure replaced or that now carry `redact`, and
  the Atlas alias rename; MISSING-FILE only the 96 retired snapshots and the fork's pruned
  `20261103172002_uptime_monitor_tier/snapshot.json`. After the merge 1 of the 70 overlap files is
  byte-identical to upstream (`AlertsService.ts`) and 69 carry the fork's delta, each a catalogue patch.
- Mirror case, found and fixed: upstream's new `signedInPageContext` (`root/session.ts`) — the builder shell
  routes and the provider connect drawer now use — was built on `isClerkAuthEnabled` alone, so a self-hosted
  viewer would have held every permission again (the run-21 review's finding #2, reintroduced). It reads
  `sessionRequired()`; `root/session.selfhost.test.ts` pins `pageContextOf` and `connectContextOf` for a
  viewer, an admin and the break-glass root.
- Other silent breaks the pre-dispatch checks caught: the fork's `tier` column was missing from the two
  snapshots upstream kept (`db:check` refused; ids recomputed as the kit does); upstream's raw-SQL
  validator refuses an alias spelled like `OrgId` (the Atlas organization alias is `atlasOrg`);
  `@maple/views/ui/avatar-tone` moved to `kit`; upstream dropped `@maple/query-engine` from the web app, so
  the Proxmox reader and the liveness read import `formatWarehouseDateTime` from `@maple/query-client`.
- Ports parity (`Layer.succeed` names, `bindings.ts` vs `ports.ts`): `bindings.ts` unchanged; upstream's new
  `SecurityAuditWorkerFetcher` arrives through `envPorts` as `None`, so `/api/security-audit/*` writes and
  the settings read answer 503 `maple-security-audit is unavailable` self-hosted (reads stay on the api).
  `AuditEventsQueueProducer`, `AwsEventsRateLimit` and `SelfHostedLoginRateLimit` are still consumed through
  `Effect.serviceOption` only (checked), so their deliberate absence holds. `McpReadService`, new in the MCP
  executor's services, needs only the warehouse.
- Wire surfaces: `packages/auth` session key derivation unchanged (only cached per env); `MAPLE_AUTH_MODE`
  is now parsed strictly (blank → `self_hosted`; anything else refuses to boot); `apps/electric-sync` no
  longer reads `ELECTRIC_SOURCE_ID`. `apps/status/src` untouched.
- Regenerated (MacBook `~/ci/maple-gates/regen-23d`…`regen-23f`, ledgers assert `head=`): route table 753 →
  750 routes (3 `deployments` routes added; 6 security-audit write and settings routes left the api),
  oxfmt'd, committed `7a26d0d6a5`; `apps/ai` MCP tool descriptors byte-identical to the textual merge.
- Pre-dispatch on the MacBook: typechecks ×13 green after the fixes; the selfhost glue type-checked through
  the api tsconfig shows the same 38 errors at the fork tip and on the merged tree (none new); `db:check`
  ok; db parity 5/5; `apps/selfhost` bun 80/80; backend alerts + claim fence + status-pages 173/173,
  warehouse 247 passed / 563 skipped, uptime 60/60; query-engine-integrations 512/512; web 6274/6275
  before the Atlas fixture fix, fork surfaces 1074/1074 after.
- Gates — GitHub Actions `selfhost gates`, workflow_dispatch on the staging branch, green run
  https://github.com/NevrLabs/maple/actions/runs/48200796694 at `f34ad3aefd` (headSha == branch head at dispatch and
  on the completed run; attempt 2, 01:14:50–01:28:28Z). Typechecks ×13 green; suites: query-engine infra + containers 122/122, chart units 3/3, query-engine-integrations 512/512 (SQL catalog baseline ✓), backend setup audit + Cloudflare 643 passed / 1 skipped, backend warehouse 247 passed / 563 skipped (real-CH e2e, env-gated), backend cost 478/478, domain status-page 71/71, status-page package 118/118, backend uptime alerts + claim fence + status-pages 173/173, scraper uptime spans 14/14, `apps/selfhost` bun 80 + 2 (status bundle), web 6275/6275 (672 files, the whole app), db parity 5/5. Bundles step green.
  - An earlier dispatch, https://github.com/NevrLabs/maple/actions/runs/48200117198, was red at `7a26d0d6a5`: the web
    typecheck could not find `@maple/query-engine` — upstream #3328 removed it from the web app and the standing
    MacBook checkout still held last run's workspace link, which hid it there (fixed `f34ad3aefd`; the regen script
    now prunes each workspace's `@maple*` links before `bun install`).
  - Attempt 1 of the green run (01:12:37Z) was red on one test: upstream's own
    `apps/web/src/queries/live.test.ts` ("a watched entry follows every insert and delete of the collection") missed
    its first tick under the whole parallel suite (three snapshots expected, two seen). The fork touches neither that
    file nor anything it imports; it passed 6/6 serially on the MacBook at the same head and in both full MacBook
    runs, and upstream's own CI at `282f7ba99a` is red for another reason (two test lanes over their 240 s budget,
    MapleTechLabs/maple run 48191418492). The failed job was rerun once; attempt 1 stays on the run as evidence.
- bun.lock: the green run's `bun-lock` artifact byte-identical to the committed merged lock (sha256 `c3bb7609…`, the same on every MacBook install) — no lock commit.
- Deploy notes (owner gate, not done): 6 PG migrations, all additive — `deployments` (table, indexes),
  `add_org_indexes_and_deletion_reservations` (table, one `ALTER TABLE`, 14 indexes),
  `merge_deployments_and_drop_redundant_alert_flow_idx` (one `DROP INDEX`), `vcs_repositories_full_name_idx`,
  `ingest_gateway_column_updates` (four column-level `GRANT UPDATE` to `maple_ingest`; the role's creating
  migration is long applied), `org_clickhouse_access_credentials` (four `ALTER TABLE`); PG ledger 262 → 268.
  No ClickHouse migration, so `ch-retention` need not rerun (PATCHES #21). New boot refusal:
  `MAPLE_AUTH_MODE` must be `self_hosted` or `clerk`. Security-audit writes are unavailable self-hosted
  until a `maple-security-audit` runtime exists. The collector image build stays parked (upstream #3183).
  The `/mcp` executor's new upstream services were not exercised beyond `apps/selfhost`'s bun tests.
- Leftovers: run 21's staging branch `selfhost-up-20261203` is still on origin (left in the
  `maple-host-metrics/sync21` worktree; named, not deleted); the merged feature branches
  `selfhost-perf-20261208` and `selfhost-perf2-20261208` are the owner's to delete. oxlint debt on the
  fork-ported web files unchanged.

## Run 24 — 2026-12-13 — upstream 282f7ba99a → ccbd4a4513 (upstream split `WarehouseQueryService.ts`)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261213`; merge
`07e44dc5ab` (parents `affab79062` selfhost tip + `ccbd4a4513`); gated head `1fc7764588` (three follow-ups on
top of the merge: `b73f92363e` route table + lock entry, `3ab81a1aeb` snapshot chain, `1fc7764588` gates.yml);
`selfhost` fast-forwarded `affab79062` → `1fc7764588` (read back). NOT deployed.

- Driver: standing daily probe (T3 scheduled task, 06:00 WIB). `git ls-remote`: `selfhost` `affab79062` (PR #50),
  upstream/main `ccbd4a4513`. N = `git rev-list --count 282f7ba99a..ccbd4a4513` = 57 commits, 829 files
  (+139.5k/−34.0k): material.
- Line reconciled before branching: 54 first-parent commits since run 23's gated head (`f34ad3aefd`) — PRs #6–#50
  (per-org model provider, ChatSessions over the durable-object shim, `/mcp` on its own graph, the scheduler's
  pollers lanes, PlanetScale figures) — carried no green `selfhost gates` at their heads (only `Selfhost images`
  builds; the last green on the branch was `191b17853e`, 2026-12-10), so the gate was dispatched on `selfhost` at
  the tip first: green https://github.com/NevrLabs/maple/actions/runs/49037813504 at `affab79062`.
- Incoming range: the query engine split (#3411/#3413 drivers, route resolution and cache policies; #3420/#3412
  bucket freshness and cached charts), alerting (checks shared per tick #3421, alert flows on effect/workflow #3331,
  SLO evaluations #3415, default anomaly noise #3400), ingest OTLP receiver and partial success (#3376–#3378,
  #3339, #3340), cost explorer and dashboard charts (#3424, #3361, #3407), the 3D service map (#3410), infra UX
  and deploy presets (#3357, #3359, #3382), MCP OTel notes and log filters (#3370, #3371), uptime retry once /
  20 s timeout (#2772), vcs webhook replay refusal (#3346), effect 4.2.1 + the December patch sweep (#3333), lint
  `no-manual-undefined-map` (#3390), Effect UI Play tests (#3368). Root catalog: effect `4.2.0` → `4.2.1`, so the
  fork's `@effect/ai-anthropic` pin follows it.
- Mirror: origin `main` fast-forwarded `282f7ba99a` → `ccbd4a4513`, pushed, read back.
- Merge `07e44dc5ab`: 15 conflicts (`git merge-tree --write-tree` listed the same 15 before any worktree
  existed), none resolved by a whole-file side pick:
  - `apps/alerting/src/scheduled.ts`, `apps/pollers/src/scheduled.ts`: the fork's `env-ports-worker` import beside
    upstream's `effect` import line (its tick helpers now come from `makeScheduledTicks`, #35's lanes untouched).
  - `apps/web/src/context.ts`, `root/session.ts`: upstream's `profilesAccess` beside `requiresSession:
    sessionRequired()` in both builders (#5).
  - `package.json`, `bun.lock`: upstream's 4.2.1 catalog plus the fork's `@effect/ai-anthropic` at 4.2.1; the
    package entry is written from the resolver (below), never by hand.
  - `kit/query-panel/states.ts`, `pages/metrics/fixture-data.ts`: the line's knip pruning of dead exports stands
    (upstream's edit to the dead `PANEL_STATES` block goes with it); upstream's new `RESOURCE_KEYS`/`SCOPES` are
    kept and `TIMESERIES` stays pruned (unused upstream too).
  - `pages/sources/model/kit/snippets.test.ts`: both sides' tests kept.
  - `packages/ai-platform/src/Llm.ts`: both sides — the fork's provider branches (`openAiCompatModel`,
    `anthropicModel`, bare-id limits) beside upstream's review-model fallback (`servedReviewFallback`, #3419).
  - uptime ×3 (#13): upstream's `writeUptimeRule` taken with the fork's `tier` inside `uptimeRuleFields` at both
    call sites and in the backfill; the fork's and upstream's new test both kept.
  - warehouse ×2 (#1): upstream's split taken and the patch re-homed — the insert branch and `insertJsonEachRow`
    in `warehouse/clickhouse-client.ts` (the function text is the fork's, 3-way merged against upstream's identical
    copy), the `selfhostWrite` ingest route in `warehouse/route-resolution.ts` (`makeResolveRoute({ …,
    selfhostWrite })`), the `CLICKHOUSE_WRITE_*` read in `WarehouseQueryService.make`. The fork's two driver tests
    moved beside upstream's into `clickhouse-client.test.ts` (the read-only test now runs on the gateway kind, as
    the fork had it), one route test added in `route-resolution.test.ts`; `WarehouseQueryService.test.ts` is
    upstream's. PATCHES #1 lists the three homes; the run-24 reconciliation section carries the path rule.
- Survival sweep (`282f7ba99a` → `affab79062`, 47 overlap files): MISSING lines only the lock's two and
  `package.json`'s one version lines (4.2.0 → 4.2.1), the two `...uptimeRuleFields({` spreads that now sit inside
  `writeUptimeRule`, `WarehouseQueryService.ts`'s 125 (every one found, whitespace-insensitive, in the three split
  files) and its test file's 25 (all in `clickhouse-client.test.ts`). No MISSING-FILE; every other fork-added line
  on the overlap files is present.
- Mirror case: upstream's new `pages/alerts/rule-editor/play.ts` (a Play test host granting `allPermissions`) and
  the `dashboard-widget-units` lab entry name the role predicates as fixtures only; no new route gate. Ports parity
  (`Layer.succeed` names, `bindings.ts` vs `ports.ts`): `bindings.ts` unchanged; the three `serviceOption` gaps stand.
  Wire surfaces: only `packages/auth/package.json`'s version. No tsconfig flag change in the gated workspaces.
  `packageManager` bun 1.4.5 == `build-images.sh`'s `oven/bun:1.4.5-slim`.
- Gate-caught on the merge: https://github.com/NevrLabs/maple/actions/runs/49039198723 was red at `07e44dc5ab` on
  one step, the db parity suite — upstream's two new migrations arrived with snapshots pointing at upstream's id
  of the snapshot the fork had recomputed (run 23), and the fork's `org_model_providers` pointed at its own copy,
  so the folder held two leaves and `db:check` refused. Fixed `3ab81a1aeb`: `tier` written into both upstream
  snapshots, the chain relinked in migration order (`org_clickhouse_access_credentials` →
  `alert_flow_workflow_journal` → `vcs_webhook_deliveries` → `org_model_providers`), ids recomputed as the kit
  does, the head carrying both sides' tables (2801 entities). That run stays as evidence.
- Regenerated (MacBook `~/ci/maple-gates/regen-24`…`regen-24c`, ledgers assert `head=`): route table 750 → 754
  routes — the model-provider group's three, which the line had carried unregenerated since PR #12, and upstream's
  `queryEngine.profileDimensions`; none removed; oxfmt'd, committed `b73f92363e`. `apps/ai` MCP tool descriptors
  byte-identical to the textual merge. Lock: the first install on the hand-resolved lock re-resolved everything
  (v2 format, 656 lines) because the `@effect/ai-anthropic@4.2.1` entry was missing; with that one line written
  from the resolver the install is byte-identical (sha256 `7c39f751…`, the same on the hosted runner's artifact).
  Mac disk: the standing checkout's install took the Data volume from 3.9 GB to 0.5 GB free; `mac-clean-safe2.sh
  -- apply` (finished gate trees, day-old temp entries; the no-ask set) had freed 2.2 GB before it.
- Pre-dispatch on the MacBook: typechecks ×16 green (the gate's 13 plus `packages/ai-platform`, `apps/alerting`,
  `apps/pollers`); the selfhost glue through the api tsconfig shows 71 errors at the head against 80 at the tip
  with no (file, code) new — the 9 tip-only ones are the SDK-build phantoms — and the two `mcp.ts` lines below are
  the same at both ends; `db:check` ok; db parity 5/5; `apps/selfhost` bun 90/90; backend warehouse 288 passed /
  568 skipped, uptime 75/75, ai-platform 121/121, web `snippets`/session/context/metrics 84/84, the schedulers'
  `scheduled` + `tick-dispatch` suites 18/18 and 16/16.
- Gates — GitHub Actions `selfhost gates`, workflow_dispatch on the staging branch, green run
  https://github.com/NevrLabs/maple/actions/runs/49041069849 at `1fc7764588` (headSha == branch head at dispatch
  and on the completed run; 23:36:28–23:48:43Z, attempt 1). Typechecks ×16 green; suites: query-engine infra +
  containers 123/123, chart units 4/4, query-engine-integrations 513/513 (SQL catalog baseline ✓), backend setup
  audit + Cloudflare 647 passed / 1 skipped, backend warehouse 288 passed / 568 skipped (real-CH e2e, env-gated),
  backend cost 478/478, domain status-page 78/78, status-page package 118/118, backend uptime alerts + claim
  fence + status-pages 173/173, scraper uptime spans 14/14, `apps/selfhost` bun 90 + 2 (status bundle), web
  6407/6407 (677 files), **new step** alerting schedulers 18/18, pollers schedulers 16/16, model provider
  121/121, db parity 5/5. Bundles step green. The fast-forward push touched `gates.yml`, so the push trigger
  started a second run at the same head (49042280459), evidence only.
- `gates.yml` (`1fc7764588`): typechecks `packages/ai-platform`, `apps/alerting` and `apps/pollers`, and runs the
  two schedulers' `scheduled` + `tick-dispatch` suites and the model-provider suite — the three surfaces this
  merge met upstream on, none of which the gate had covered (the bundle step only resolves imports).
- bun.lock: the green run's `bun-lock` artifact byte-identical to the committed lock (sha256 `7c39f751…`) — no
  lock commit beyond the one entry in `b73f92363e`.
- Deploy notes (owner gate, not done): 2 PG migrations, both additive — `alert_flow_workflow_journal` (tables
  `alert_flow_activities`, `alert_flow_deferreds`, column `alert_flow_runs.engine_version`, three indexes incl. one
  partial) and `vcs_webhook_deliveries` (table, index). Migration folder 269 → 271 (run 23's 268, the fork's
  `org_model_providers` from PR #12 → 269, these two → 271); none of the three is applied on a deployment yet.
  No ClickHouse migration, so `ch-retention` need not rerun (PATCHES #21).
  Runtime bump: effect 4.2.1 everywhere (`@effect/*` with it, `@effect/ai-anthropic` 4.2.1). The alert
  flow engine now runs on effect/workflow (#3331): existing flow runs are re-driven by the new journal tables.
  Security-audit writes stay unavailable self-hosted (run 23). Collector image build still parked (upstream #3183).
- Leftovers:
  - Pre-existing on the line, not this merge: `apps/selfhost/src/mcp.ts:113–114` calls `Effect.catchAllCause` and
    `Effect.zipRight`; neither is exported by effect 4.2.0 or 4.2.1, so the `/api/chat/*` failure path throws
    instead of answering `unavailable()`. Invisible to the gate (`apps/selfhost` is bundled, not typechecked).
    PR #51 (`fix/selfhost-http-effects`, head `f3c4393458`, its own gate green 49036883979) was open on this
    surface during the run; it now merges onto `1fc7764588`.
  - MacBook Data volume at 100%: 545 MiB free after this run. The no-ask cleanup is spent; the rest (`~/ci/*`
    trees ~65 GB, `~/Library/Caches` 20 GB, the bun cache 11 GB) is an owner cleanup round. The next MacBook gate
    or image build needs it first.
  - `selfhost-up-20261203` (run 21) still on origin; the merged feature branches are the owner's to delete.
    `gates.yml` step labels still say "(PATCHES #28)" over suites that are upstream's own tests.

## Deploy — 2026-12-14 — PR #51 on CT130 (COMPLETE) and Noovoleum (staged, unmerged) — owner go: "keep going until it's deployed on fxcluster and noov"

- PR #51 (`fix/selfhost-http-effects`) merged at `694fd0876f` into `d0f42cee22fa` (tree identical to the gated head; `selfhost gates`
  49125475264 on the head, 49189127796 on the tip). Ten CodeRabbit rounds, all inline threads resolved except the session-slot race,
  which the owner took as a follow-up: Kaneo IT-87 (task.noovoleum.site, IT board). Fork CI stays red on nine base-owned lanes.
  The independent reviewer route (devin-swe) returned no reply three times; no second model was substituted.
- Images: NevrLabs/maple 49189134301 (noovoleum) and 49189130756 (homelab) on `d0f42cee`. selfhost `d0f42cee@sha256:2a415d95…`,
  web `d0f42cee-noovoleum@sha256:8607a27f…`, web `d0f42cee-homelab@sha256:29530373…`; index digests carry amd64 + arm64.
  `smoke arm64` red in the noovoleum run with the by-design `Configuration error: MAPLE_INTERNAL_ORG_ID is required`; green in the
  homelab run.
- CT130: pulled from ghcr on the guest (image IDs equal the registry digests; its web already ran the Actions homelab flavor).
  PBS snapshot `pbs-deepvault:backup/ct/130/2026-12-14T01:07:33Z`. Rehearsal on the production dump with this exact image: restore
  ok, 269 -> 271, 171 -> 174 public tables, `alert_flow_runs.engine_version integer NOT NULL DEFAULT 1`. Cutover 01:17:03-01:17:53Z
  (writers down 29 s): api/alerting/scraper/electric-sync/migrate + web on `d0f42cee`; status, ingest and collector unchanged.
  Setup Health 36/10, same IDs and counts before and after; restarts 0 (`status` restart=1 is from 2026-12-13); incidents since the
  window 0/0/0; `/_api/health` 200; chat history for a well-formed session id, anonymous: 401 + `access-control-allow-origin: *`
  (the PR's CORS on the chat graph); `/mcp` initialize, anonymous: 401 + Bearer challenge. Rollback:
  `/opt/maple/backups/feature-20261214T010716Z/compose.override.pre-feature.yaml`.
- Noovoleum: infra-deploy-docker #219 (head `f404e82a`, validate-pr green): selfhost x7 + web to the digests above, `COMMIT_SHA`
  `d0f42cee22fa`; ingest `70b4bda4` and collector `57032169` kept on purpose (ingest inputs changed in the range, but moving the
  company intake is its own rollout). NOT merged at this commit: the production-dump rehearsal, baseline readback, recreate
  announcement and acceptance all need an AWS SSO session, which had expired on the agent host. A later commit records the merge.

## Deploy — 2026-12-14T11:41Z — PR #51 on Noovoleum — COMPLETE (the staged half above, closed)

- Gate: AWS SSO renewed by the owner (device-code sign-in) at 11:25Z. Fresh dump `20261214T112725Z` (`backup --once`, three checksums
  OK) rehearsed on the MacBook with the pinned digest `2a415d95…` (arm64 leg): restore ok, PG 269 -> 271 (exactly
  `20261209184456_alert_flow_workflow_journal`, `20261210090617_vcs_webhook_deliveries`), 171 -> 174 public tables. CH 79 = 79
  (no ClickHouse migration in the range). The MacBook's old `pg-rehearse.sh` was gone; the replacement is
  `scripts/mac-pg-rehearse.sh` in the operations skill.
- Baseline 11:26Z: every pin equal to its running image, restarts 0 on all services, PG 269, CH 79, `migrate-gate: PASS (no
  pending)`, 0 error-level lines per service, freshness <= 46 s.
- No window: the supervisor thread settled on 2026-12-04 and said to read the Noov ledger directly; it holds `ALL DONE`, no holds.
- infra-deploy-docker #219 squash-merged as `eed8aa06e5` at 11:39:51Z (head `f404e82a`, four checks green, not behind `main`);
  `Deploy Infrastructure` run 49277778915 success on that sha. Selfhost x7 + web on `d0f42cee`; ingest `70b4bda4` and collector
  `57032169` kept (ingest inputs changed in the range; moving the company intake is its own rollout).
- Acceptance 11:46-11:48Z: clone `eed8aa0`, 18/18 containers on their pinned images, restarts 0; recreated api, alerting, scraper,
  electric-sync, status, web, migrate, ch-retention, init-dirs at 11:41Z; ingest, collector, postgres, electric, proxy untouched.
  `migrate` exit 0 with the two migrations applied at 11:41:02Z, `migrate-gate: PASS (no pending)`, `ch-retention` readback ok,
  PG 271, CH 79. Error-level lines since the recreate: 0 on api, alerting, scraper, electric-sync, status; the scraper logged two
  `Maple API unreachable` transport errors in the seconds between its start and the api listening (rollout order, not recurring).
  Alerting `/health` 200 with every lane ok (`planetscale` 2.2 s, `cost_sync`, `cloudflare_analytics`); no `Alert rule evaluation
  failed`. Freshness 2-40 s. PR #51's routes on prod: chat history for a well-formed id, anonymous -> 401 +
  `access-control-allow-origin: *`; malformed id -> 400; `/mcp` initialize -> 401 + Bearer challenge; through the proxy
  `/_api/api/selfhost/users` 401, controls 404, `/_api/health` 200. The bundle carries the refuse strings and the session schema.
  Known noise only: `MAPLE_SESSION_SIGNING_SECRET is not set`, `Workers cache unavailable`, `incident classifier is not
  available`, and the `maple-backup-run-770eb2e2db5c` one-off Up since 11-27.
- Rollback: revert #219. The two migrations are additive; the previous image ignores the new tables and column.
## Deploy — 2026-12-14T20:31Z / 20:36Z — PR #52 on CT130 and Noovoleum — COMPLETE — owner go: "keep going until it's deployed on fxcluster and noov"

PR #52 merged into `selfhost` as `89529b463df0` at 20:13:11Z (gated head `be3d73288f0e`, gates 49356169513 green; upstream CI red
only on the base-owned lanes, triaged per head; every inline review finding fixed with a red-then-green story test; architecture
findings dispositioned: rotation conflict check = Kaneo IT-88, the rest by design). Images from `selfhost-images.yml` on that sha
(noovoleum run 49382225596, homelab run 49382236097; every `manifest` job green, `smoke arm64` red by design):
`maple-selfhost:89529b46@sha256:595097d2…`, `maple-web:89529b46-noovoleum@sha256:6edbe560…`, `maple-web:89529b46-homelab@sha256:157aae6b…`.
No Postgres or ClickHouse migration in the range `d0f42cee..89529b46` (PG ledger stays 271, CH 79); secrets files, the fork
compose file and the ingest/collector inputs are unchanged.

- CT130 (fxcluster): images pulled from ghcr on the guest (image IDs == index digests), PBS snapshot
  `pbs-deepvault:backup/ct/130/2026-12-14T20:16:03Z`, backup `/opt/maple/backups/pr52-20261214T201601Z` (copies, manifests,
  `hot-pre-89529b46.dump`, `quiesced-pre-89529b46.dump` + sha256, `compose.override.pre-feature.yaml` = rollback). Rehearsal on
  the hot dump with this image: 271 -> 271 migrations, 174 tables, "Up to date". Cutover 20:31:17-20:31:47Z, writers down 16 s.
  Verified: api/alerting/scraper/electric-sync/migrate + web on 89529b46, untouched services keep image and StartedAt, restarts 0
  (`status` keeps its pre-existing 1), PG 271, api/alerting error lines 0 since start, health 10 fail IDs unchanged (same counts),
  `/_api/health` 200, `/_api/internal/model-provider` 401, `/mcp` 401 + challenge, `/api/chat/*` reaches the in-process chat router;
  bundle receipts: `api.js` carries the validation and failure copy, one web asset carries the PR #52 endpoint copy.
- Noovoleum: dump `20261214T201736Z` (`backup --once`, checksums OK) rehearsed on the MacBook with the pinned digest (arm64 leg):
  271 -> 271, 174 public tables, `migrate_rc=0`, "Up to date". Baseline 20:17Z: 18/18 pins == running, restarts 0, PG 271, CH 79,
  error-level 0. Supervisor thread answered "No window … Merge away" (20:34Z). infra-deploy-docker #220 squash-merged as
  `b4b83c32fa` at 20:35:04Z (head `51830e19fa`, three checks green, CodeRabbit no findings); `Deploy Infrastructure` run
  49386540392 on that sha. Acceptance 20:37Z and 20:41Z: 18/18 on pinned images, restarts 0, PG 271, CH 79, `migrate-gate: PASS
  (no pending)`, `ch-retention` readback ok, error-level 0 on api/alerting/electric-sync/status/ingest (scraper: two
  `Maple API unreachable` transport errors between its start and the api listening, rollout order), freshness 4-33 s, alerting
  `/health` ok on all four worker-prefixed schedules, bundle receipts as on CT130; routes: `/health` 200, `GET`/`PUT
  /internal/model-provider` 401, `/api/selfhost/users` 401, control 404, `/mcp` 401 + Bearer challenge.
- Open for the administrator (both deployments): the stored org provider row predates the validation and is not rewritten by a
  deploy — Noovoleum's is `anthropic | workload_identity | <empty endpoint> | claude-sonnt-5-5`. Until it is re-saved with an
  endpoint of the org's own (or switched to an API key / Maple managed), investigations on that row keep failing; with #52 the
  failure row now names the reason. The set-time validation refuses the row from now on.
- Rollback: CT130 = `compose.override.pre-feature.yaml` + `up -d`; Noovoleum = revert #220. No migration to undo.
- Records: talos `~/deploy/maple/STATUS.md` (`fork-deploy pr52-89529b46 … COMPLETE` ×2), Noovoleum ledger
  (`89529b46 DEPLOYED+VERIFIED`). Prod dump copies deleted from this host and the MacBook after the rehearsal.

## Run 25 — 2026-12-16 — upstream ccbd4a4513 → 9e9e90057e (upstream pruned its snapshots, retired the uptime backfill, adopted failure-counted uptime)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261216`; merge `bff6bc0884`
(parents `2595f553c0` selfhost tip + `9e9e90057e`); gated head `3a70c6bbee` (seven follow-ups on top of the merge:
`97ee2ad570` SQL baseline, `e92ce59cd9`, `00a1640990`, `134b90e963`, `324a76ee38`, `7bb487129e`, `3a70c6bbee`);
`selfhost` fast-forwarded `2595f553c0` → `3a70c6bbee` (read back). NOT deployed.

- Driver: standing daily probe (T3 scheduled task). `git ls-remote`: `selfhost` `2595f553c0` (a docs commit on PR #52's
  merge `89529b463d`; gated head `be3d73288f0e`, gates 49356169513 green, the merge's tree equals the gated head's),
  upstream/main `9e9e90057e`. N = `git rev-list --count ccbd4a4513..9e9e90057e` = 82 commits, 4288 files
  (+152.6k/−163.9k): material. (The main checkout's SYNC-LOG sits at run 6; the count reads `origin/selfhost`'s copy.)
- Incoming range: snapshot pruning (#3473), service splits (#3440/#3443/#3447), status-page failure-counted uptime and
  scaled day states (#3437), rendered design rules (#3472), the Effect numbers baseline removal (#3438/#3444), semconv
  host/k8s keys (#3492/#3493), services table sorting (#3498), overview cards (#3495/#3496/#3499), DeepSeek for chat,
  reviews and audit discovery (#3500), the alert-perf series (#3483–#3488), the Oracle laws and the Effect audit
  (#3442–#3460), MCP tool expansions (#3396–#3405), unused query types and retired integration code
  (#3480/#3486/#3491), deploy presets (#3425). Root `package.json` and `bun.lock` auto-merged; effect stays 4.2.1 (new:
  `@anomaly/tear`, `magic-string`, `oxc-parser`, `postcss`; `@effect/platform-cloudflare` 4.2.1).
- Mirror: origin `main` fast-forwarded `ccbd4a4513` → `9e9e90057e`, pushed, read back.
- Merge `bff6bc0884`: 176 conflicts (`git merge-tree --write-tree --name-only` pre-listed the same 176; 172 content, 4
  modify/delete), none resolved by a whole-file side pick without proof:
  - 131 fixture/state/local-ui fixture files: PR #17's knip pruning and upstream's #3468/#3491 removed the same dead
    exports (151 conflict hunks were both sides deleting the same block). Each hunk took upstream's side only where the
    fork's side was a sub-sequence of upstream's or of the base's; the ten files where that rule dropped a closing
    bracket, and the two whose comments upstream reworded, took upstream's content in `e92ce59cd9`.
  - `apps/ai/src/{evals/chat-turn,routes/chat-sessions.http}.ts`: both sides' imports (the fork's `Layer`/
    `FetchHttpClient` and the ownership check beside upstream's `Num`/`DateTime`).
  - `apps/{alerting,pollers}/src/scheduled.ts`: the fork's `env-ports-worker` import beside upstream's `Num` import.
  - `apps/web/src/root/session.ts`, `platform/oauth-return-boot.ts`, `pages/dashboards/list/view-header.ts`,
    `pages/settings/ai/AiTab.ts`, `route/search.ts`, `root/shell/effects.ts`,
    `pages/services/{ListView,ServicesListPage,list-messages}.ts`: #5's `sessionRequired()`/`isViewerSession`/OIDC boot,
    #14's `dead` and liveness badge, #3/#18/#26's routes beside upstream's `canReadDeployments`, `sortBy`/`sortDir`,
    `isComplete`, `serviceRuntime`.
  - `packages/domain/package.json`: upstream's exports map plus the fork's two keys (`./model-oidc`, `./model-provider`)
    where the fork had them. `source-health.ts`: the fork's four `PUSH` entries beside upstream's `Num.*` prometheus line.
  - `packages/domain/src/status-page.ts` + its tests, `packages/status-page/src/*`: #11 re-expressed on upstream #3437 —
    `uptimePercent` is upstream's `badChecks` fold now, `rowStatus` stays and reads `badChecks`, the client script is
    upstream's `bad(c)`; the fork's expectation comments went with upstream's own.
  - `packages/backend/src/services/uptime/UptimeAlertSource.ts`: upstream removed the rule backfill; the fork's only
    lines were inside it, so the file is upstream's (#13 shrinks to the two `writeUptimeRule` sites).
  - `CostSyncService.ts`: upstream's `...connections.adapters` spread, and the fork's MongoDB/Twilio adapters move into
    upstream's new `CostConnectionProviders` map beside `morph`. `PlanetScaleMetricsService.ts`: the fork's cluster rows
    in upstream's `Num.*` window. `aws/oidc.ts`: the fork's `seconds` parameter with upstream's `Num.*` claims.
    `SourcesService.ts`: both import sets (the fork's reads use `Option`/`Rec`/`Result`). `auto-incidents.ts`: the
    `isInformationalGroup` import beside upstream's.
  - Query engine: `cost.ts` drops the unused `CostBreakdownOutput` interface (the `costSize` select and ordering stay);
    `infra-partials.ts` keeps #32's whole-hour condition inside upstream's canonical metric filter; `service-infra.ts`
    re-expresses #28's kubelet `*_request_utilization` spellings through `infraMetricVariants` in upstream's `point.*`
    pod query; QE-integrations `planetscale-infra.ts` drops its unused output interface (the `Rec` import stays),
    `product/setup-audit.ts` keeps #16's `auditNativeSpanProfileByServiceQuery` and drops the unused row interface.
    `catalog.sql` took upstream's copy and the update workflow regenerated it (`97ee2ad570`, its paths filter matching a
    branch's first push); `integrations.sql` was already byte-identical to its regeneration.
  - `packages/views`: `planetscale-metric-series.ts` (both import sets), `kit/icons.generated.ts` (upstream's compact
    `strokeIcon` forms plus the fork's `TwilioIcon`), `service-map-utils.ts` (the fork's `keyOf` structure with
    upstream's `Num.divideUnsafe`).
  - Snapshots (modify/delete ×2, content ×2 — git's rename detection had dragged the fork's `tier` edits onto upstream's
    two new snapshots): upstream keeps only `20261213133532_require_alert_tiers_and_history` and
    `20261213203129_alert_delivery_sends`; both now carry the 15 fork-only entities (`uptime_monitors.tier` at position
    14 with the later columns shifted; `org_model_providers` + its 13 columns), ids recomputed with the kit's formula
    (proven on the untouched upstream snapshots and the fork's own head first: `c1b5094ed185` → `f20fadc0a68e`), the
    fork's `org_model_providers` snapshot removed with its pruned parent.
- Survival sweep (`ccbd4a4513` → `2595f553c0`, 260 overlap files): 229 MISSING + 4 MISSING-FILE, every one explained —
  reworded imports/comments (the fixture group, `chat-turn`, `AiTab`, the status-page test comments), `Num.*` forms of
  the same expressions (`oidc.ts`, `PlanetScaleMetricsService.ts`, the PlanetScale fixture, `service-map-utils.ts`),
  #11's superseded `uptimePercent`/script lines, #13's backfill lines, the unused interfaces (`CostBreakdownOutput`,
  `PlanetScaleInfraTimeseriesOutput`), `catalog.sql` pending regeneration, and the two pruned snapshots plus
  `kit/query-panel/{fixtures,states}.ts` (deleted upstream, no importers).
- Pre-dispatch on the MacBook (`~/ci/maple-gates/regen-25{,b,c,d,e}`, a fresh clone at `~/ci/maple-gates/regen-25/src` —
  the standing checkout was gone; ledgers assert `head=`): lock byte-identical at every pass (sha256 `9a4d5ddd…`);
  `db:check` ok; db parity 5/5; the selfhost glue through the api tsconfig carries the same 62 (file, code) errors at
  the tip and on the merge (none new). It caught, as follow-up commits: the dropped `Rec` import (`planetscale-infra.ts`
  uses `Rec.values` between the hunks), `flatMap` over a `string[]` and then a spread into `CH.inList`'s single list
  argument (`service-infra.ts`), the service-map fold typed with upstream's `AggregatedOverview` and then — after
  upstream's own `service-map-utils.test.ts` failed — folded through `aggregateServiceOverviews` under the split rule,
  `EMPTY_SETTINGS` and `localTraceDetailFixtureLayer` (PR #17's pruning had removed exports upstream's new code
  imports; local-ui had not typechecked since), and the Proxmox page's four #3472 design-rule hits (`tracking-caption`,
  no radius on the kit `Meter`, no colour transition, the kit `Badge` for the offline chip).
- Ports parity (`Layer.succeed` names, `bindings.ts` vs `ports.ts`): `bindings.ts` unchanged; the three known gaps
  stand. Wire surfaces: `packages/auth` is arithmetic-only (the session wire is unchanged); `apps/status` `ports.ts`
  unchanged, `handler.ts`/`storage.ts` arithmetic-only. No tsconfig flag change in the gated workspaces.
  `packageManager` bun 1.4.5 == `build-images.sh`'s `oven/bun:1.4.5-slim`. Mirror case: the range's 31 new web files
  name the role predicates only as lab fixtures (`grants: Policy.allPermissions`), no new route gate; no
  `requiresSession: isClerkAuthEnabled` site remains in the tree.
- Regenerated: route table 754 → 756 (`integrations.githubSetPrReviewMany`, `queryEngine.deploymentTraffic`; none
  removed), `134b90e963`. `apps/ai` MCP tool descriptors byte-identical to the textual merge.
- Gates — GitHub Actions `selfhost gates`, workflow_dispatch on the staging branch, green run
  https://github.com/NevrLabs/maple/actions/runs/49705168063 at `3a70c6bbee` (headSha == branch head at dispatch and on
  the completed run; 02:52:08–03:05:26Z, attempt 1). Typechecks ×17 green; suites: query-engine host figures and infra
  125/125, views chart units + service map 126/126, query-engine-integrations 504/504 (SQL catalog baseline ✓), backend
  setup audit + Cloudflare 652 passed / 1 skipped, backend warehouse 266 passed / 569 skipped (real-CH e2e, env-gated),
  backend cost 481/481, domain status-page 78/78, status-page package 126/126, backend uptime alerts + claim fence +
  status-pages 171/171, scraper uptime spans 14/14, `apps/selfhost` bun 97 + 2 (status bundle), web 6587/6587 (688 files),
  alerting schedulers 18/18, pollers schedulers 16/16, model provider 128/128, db parity 5/5. Bundles step green.
- `gates.yml` (`3a70c6bbee`): typechecks `apps/local-ui` and runs the views service-map suite beside the chart-unit
  file — the two surfaces this merge met upstream on that sat under no step.
- bun.lock: the green run's `bun-lock` artifact byte-identical to the committed lock (sha256 `9a4d5ddd…`) — no lock
  commit.
- Deploy notes (owner gate, not done): 5 PG migrations, folder 271 → 276, none applied on a deployment yet. Additive:
  `vcs_repository_pr_activity` (table + index), `alert_delivery_sends` (table, two indexes, a foreign key),
  `gcp_connectors.security_generation` (column). `alert_flow_workflow_default` sets `alert_flow_runs.engine_version`
  default 2 and **refuses to run while any `alert_flow_runs` row with `engine_version < 2` is `running` or
  `incident_open`** ("Finish active token-based alert flows before upgrading") — check before the cutover.
  `require_alert_tiers_and_history` is data-changing: it rewrites `alert_rules.thresholds_json` from the single-tier
  columns (severity, value, upper, destination order preserved), replays `alert_rule_states` counters into
  `history_json` where the old policy is replayable and resets them where not (open incidents and signal episodes
  kept), then sets both NOT NULL; undone only by restoring the pre-deploy dump. ClickHouse: 2 migrations (79 → 81);
  `0080`/`0081` drop and recreate the `infra_metrics_hourly_{sum,gauge}_mv` views — a gap, not a loss (rows inserted
  into the raw metric tables while a view is down never reach `infra_metrics_hourly`); `infra_metrics_hourly` is not in
  the fork's `retention.sql`, so `ch-retention` need not rerun (PATCHES #21). Runtime: effect stays 4.2.1; alert state
  now carries `history_json`/`thresholds_json` as required columns (the fork's #27 fence tests pass on it).
- Leftovers: `selfhost-up-20261203` (run 21) and `selfhost-homelab-up-20261209` (run 23's staging) are still on origin —
  the owner's to delete. PR #53 (`feat/model-provider-wif-exchange`, open against `selfhost`) and PR #14 merge onto the
  new line; PR #10 targets a branch from 2026-11-15. The fork's lint lane still carries 313 errors in the fork-only web
  files (none a `maple/*` design rule; outside the gate). Upstream's views browser tests fail on the MacBook with
  "Frame was detached" (Playwright there; not a gate step; upstream's CI is green at `9e9e90057e`).

## Deploy — 2026-12-16T04:50Z / 05:34Z — PR #53 on CT130 and Noovoleum — COMPLETE — owner go: "keep going until it's deployed on fxcluster and noov" / "done, continue"

PR #53 merged into `selfhost` as `7c51b8eb80` at 04:34:58Z (final head `d5a506d207`, gates 49717565656 green; upstream CI red only
on the nine base-owned lanes, triaged per head; CodeRabbit's pass on the final head raised no finding, 27/27 inline threads
resolved; the range also carries the run 25 sync, `bff6bc0884`). Images from `selfhost-images.yml` on that sha (noovoleum run
49719495992, homelab run 49719500004; every `manifest` job green): `maple-selfhost:7c51b8eb@sha256:dd2b2863…`,
`maple-web:7c51b8eb-noovoleum@sha256:95d95a46…`, `maple-web:7c51b8eb-homelab@sha256:d47bf537…`.
Range `89529b46..7c51b8eb`: Postgres 271 -> 277 (`vcs_repository_pr_activity`, `gcp_security_generation`,
`alert_flow_workflow_default`, `require_alert_tiers_and_history`, `alert_delivery_sends` from upstream, and #53's
`model_provider_federation`: one nullable `federation` jsonb column on `org_model_providers`); ClickHouse 79 -> 81 (`0080`, `0081`:
each drops and recreates the two `infra_metrics_hourly` views straight away, nothing rebuilt, no TTL change). Secrets files, the
fork compose file and the stack's env are unchanged; ingest (`70b4bda4`, own `COMMIT_SHA`) and the collector (`57032169`) keep
their pins on Noovoleum.

- CT130 (fxcluster): images pulled from ghcr on the guest (image IDs == index digests), PBS snapshot
  `ct/130/2026-12-16T04:45:40Z`, backup `/opt/maple/backups/pr53-20261216T044552Z` (hot + quiesced dumps + sha256,
  `compose.override.pre-feature.yaml` = rollback). Rehearsals with this image: Postgres on the hot dump 271 -> 277; ClickHouse in
  scratch databases `mpr53_r80`/`mpr53_r81` on clickhouse-01, the live ledger untouched. Cutover 04:49:12-04:49:58Z, writers down
  43 s. Verified: api/alerting/scraper/electric-sync/migrate + web on 7c51b8eb, restarts 0, PG 277, CH 81, 174 -> 176 tables,
  error lines 0 since start, incidents 0, health fail IDs unchanged (LOG-02 +1 = traefik entering the 6 h window, not Maple),
  the hourly rollup writing through the recreated views. `/_api/oidc/models/.well-known/openid-configuration` answers 404 here:
  this host sets no `MAPLE_AWS_OIDC_SIGNING_KEY`, so no federated provider row can resolve on it (by design).
- Noovoleum: dump `20261216T043951Z` (`backup --once`, checksums OK) rehearsed on the MacBook with the pinned digest (arm64 leg):
  Postgres 271 -> 277, 176 public tables, `migrate_rc=0`; ClickHouse schema restored (140 objects), ledger seeded with the live 79
  rows -> 81, `apply_rc=0`, `migrate-gate: PASS (no pending)`, `tiering.sql` rc 0, `retention-assert ok (10 tables)`. Baseline
  04:40Z: 18/18 pins == running, restarts 0, PG 271, CH 79, error-level 0. Supervisor thread answered "No window … Merge on
  green" (05:22:35Z). infra-deploy-docker #221 squash-merged as `9f0fa0072f` at 05:32:58Z (head `49bdde1769`, four checks green,
  CodeRabbit "No actionable comments"); `Deploy Infrastructure` run 49727348769 on that sha. Acceptance 05:36Z and 05:39Z: 18/18
  on pinned images, restarts 0, `migrate` exit 0 ("2 migrations and 0 features applied"), PG 277, CH 81, `migrate-gate: PASS`,
  `ch-retention` readback ok, error-level 0 on api/alerting/electric-sync/status/ingest (scraper: two `Maple API unreachable`
  transport errors between its start and the api listening, rollout order), api 5xx 0, freshness 4-54 s, alerting `/health` ok on
  all four worker-prefixed schedules (planetscale, cost_sync, cloudflare_analytics lanes ok). The PR #53 issuer is live:
  `/_api/oidc/models/.well-known/openid-configuration` 200 (issuer, `jwks_uri`, RS256) and `/_api/oidc/models/jwks.json` 200;
  `org_model_providers.federation` is `jsonb` nullable.
- Open for the administrator (Noovoleum; CT130 cannot resolve a federated row): the stored org provider row predates #53 and is
  not rewritten by a deploy — it is `anthropic | workload_identity | https://api.anthropic.com/v1 | claude-sonnet-5-5`, federation
  null (saved 2026-12-15). To use the provider's federation: register Maple's issuer
  `https://monitoring.noovoleum.dev/_api/oidc/models` and audience `maple-models` in the provider's console (Anthropic: a
  federation rule on the token's `sub`, with the JWKS inline since the API sits behind Cloudflare Access; OpenAI: an uploaded
  JWKS), then re-save the row with the federation IDs and no endpoint of its own.
- Pre-existing, not touched: Noovoleum's `maple-backup-run-770eb2e2db5c` is the looping `backup sh /backup.sh --once` duplicate
  from 2026-11-27 (a deletion candidate for the IT board).
- Rollback: CT130 = `compose.override.pre-feature.yaml` + `up -d`; Noovoleum = revert #221. The six Postgres migrations are
  additive and the two ClickHouse views keep their names, so the previous image ignores both.
- Records: talos `~/deploy/maple/STATUS.md` (`fork-deploy pr53-7c51b8eb … COMPLETE` x2), Noovoleum ledger (`7c51b8eb
  DEPLOYED+VERIFIED`). Prod dump copies deleted from this host and the MacBook after the rehearsal. The MacBook rehearsal
  scripts lost in its disk cleanup are rebuilt in the operating skill: `scripts/mac-pg-rehearse.sh` and
  `scripts/mac-ch-rehearse.sh`.

## Run 26 — 2026-12-19 — upstream 9e9e90057e → 89480bf567 (MCP Apps on the public MCP server, Smart Alerts, the trace-list rework)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261219`; merge `efcca49f20`
(parents `7fea025f48` selfhost tip + `89480bf567`); gated head `3056e3a808` (seven follow-ups on top of the merge:
`ada82745c2` SQL baseline, `ed98ac7ae2` #33's page, `260e182eff` + `3fc75bae1a` snapshots, `c9859ff717` + `3056e3a808`
backend test doubles, `050e44c9c7` route table); `selfhost` fast-forwarded `7fea025f48` → 3056e3a808 (read back).
NOT deployed.

- Driver: the owner's ask ("Maple has implemented MCP app support just a couple of days ago; check upstream and
  merge it") — the standing probe had not run since run 25. `git ls-remote`: `selfhost` `7fea025f48` (PR #53's merge
  `7c51b8eb80` gated on its own head `d5a506d207`, 49717565656 green, plus the deploy-record docs commit), `main`
  `9e9e90057e`, upstream/main `89480bf567`. N = `git rev-list --count 9e9e90057e..89480bf567` = 41 commits, 819 files
  (+199.8k/−8.0k; `packages/backend` 190, `apps/web` 157, `apps/ai` 85, `packages/query-engine` 78): material.
  No pushed-but-unrecorded candidate (`selfhost-up-20261203`, `selfhost-homelab-up-20261209` and
  `selfhost-homelab-up-20261115` are runs 21/23's and the old line's staging branches, all recorded complete).
- Incoming range: **MCP Apps** (#3518: nine read-only tools link `ui://maple/investigate-v1.html`, a self-contained
  browser document the host opens on the tool's structured result; follow-ups #3530 repeat guard and warehouse-read
  reuse, #3533 service versions and HTTP request rates apart from entry spans), Smart Alerts (the page, settings,
  shadow decisions and evidence #3505–#3513/#3516/#3532; the shadow worker #3504 is an opt-in Alchemy Worker, not
  self-hosted), the infra chart rework (#3502/#3503: linked cursor, synced readouts, drag-to-zoom, a required
  `onLinkedCursor`), the trace list (rootless traces, span-count sort/filter, linked-from #3479/#3520), OTel
  fidelity (span flags and dropped counts, log event names #3519/#3524), metric temporality and key rollups
  (#3478/#3521), service dependencies (#3517), runtime templates (#3522), GenAI on the trace list (#3529), the
  Effect architecture dashboard (#3525/#3527), deps: ts 7.1.2, tsgo 0.78.0, oxlint 1.97.0, tsrs 7.1.0-rc.3,
  `@clerk/backend` ^3.41.0 (#3544); effect stays 4.2.1, bun 1.4.5 == `build-images.sh`.
- Mirror: origin `main` fast-forwarded `9e9e90057e` → `89480bf567`, pushed, read back.
- Merge `efcca49f20`: 2 content conflicts (`git merge-tree --write-tree --name-only` pre-listed the same 2), 54
  auto-merged overlap files. `apps/web/src/kit/MetricChartCards.ts`: the fork's delta is #33 alone (`4b40a4d3b2`,
  a `SeriesLegend` on multi-series cards) and upstream #3503 ships an interactive multi-series legend on the same
  cards, so the file is upstream's; #33's own caller (`planetscale-db/Usage.ts`) is the third `MetricChartCards`
  caller upstream made `onLinkedCursor` required on, ported the way #3503 threaded its AWS and Railway pages
  (`UsageOptions.onLinkedCursor`, `GotLinkedCursor` beside `GotChartMessage`, `navigate(... zoomSearchPatch(range))`
  keeping the branch filters and dropping the preset; the story pins the URL) in `ed98ac7ae2`.
  `packages/query-engine/src/__sql_baseline__/catalog.sql`: upstream's copy in the merge; `update-sql-baseline.yml`
  regenerated it on the branch (`ada82745c2`, 36 873 lines = upstream's 36 836 + the fork's; run 50451247623).
- Survival sweep (`9e9e90057e` → `7fea025f48`, 51 overlap files): 165 MISSING lines, all explained — 155 in
  `catalog.sql` (pending regeneration; 152 return verbatim, the three #39 service-map builders return under new
  hash tags because upstream #3533 changed the SQL they embed) and 10 in `MetricChartCards.ts` (#33's legend,
  superseded). No MISSING-FILE; every other fork line is present.
- Snapshots (the run-24 three-way chain again): upstream's four new migrations (`smart_alerts_shadow`,
  `alert_rule_states_last_reported_at`, `smart_alerts_settings`, `smart_alerts_evidence`) were generated on
  upstream's chain — no fork entities, the first pointing at upstream's `alert_delivery_sends` id — and
  `db:check` refused ("parent snapshot add55289368d is not in the folder"). Each of the four now carries the 16
  fork-only entities (`uptime_monitors`' columns in the fork's order, `tier` at position 14; `org_model_providers`
  with 14 columns, `federation` included, since #53's migration predates them on both deployments), ids recomputed
  with the kit's formula (proven on the six untouched snapshots first) and `prevIds` relinked. The kit requires a
  snapshot on every migration sorting after the first one carrying one, so the fork's `model_provider_federation`
  keeps its snapshot and the chain hangs off it: `f20fadc0a6` → `4f0acf4e60` → `8aebc3ff49` → `a07ed88198` →
  `62226b8ddc` → `809e30c76d`, one leaf (2 846 entities = upstream's 2 830 + 16). Proven on the MacBook:
  `db:check` ok, parity 5/5, the db suite 99/99.
- Pre-dispatch on the MacBook (`~/ci/maple-gates/regen-26{,b,c}`, a fresh clone at `regen-26/src`, left in place as
  the standing checkout; ledgers assert `head=`): lock byte-identical at every pass (sha256 `3bbfec84…`, no lock
  commit); `apps/ai` MCP tool descriptors byte-identical to the textual merge; route table 756 → 762
  (`queryEngine.serviceProcessRuntimes`, `queryEngine.spanLinkedFrom`, four `smartAlerts` reads; none removed;
  `050e44c9c7`); the selfhost glue through the api tsconfig carries the same 62 (file, code) errors at the tip and
  on the head. It caught, as follow-up commits: upstream dropped the `exclude` of `src/**/*.test.ts` from
  `packages/backend/tsconfig.json`, so the workspace's typecheck now reads the fork's test files — the claim-fence
  suite typed its services as `AlertsServiceApi` where `alertServices` is `AlertServices` (five APIs) and its
  hand-built warehouse double's `compiledQuery` lambda had untyped parameters on the overloaded port (now through
  `makeWarehouseServiceStub`); the model-provider suite's `ride` helper takes `E extends ModelCredentialError`; the
  Atlas presence read answers the wire row through `answeringCompiledQuery` instead of decoded rows.
- Ports parity (`Layer.succeed` names, `bindings.ts` vs `ports.ts`): `bindings.ts` unchanged; the three known gaps
  stand. Wire surfaces: `Env.ts` adds an optional `SHADOW_INTERNAL_TOKEN` (the shadow worker's; nothing to pass on
  the selfhost), `packages/auth` is a `@clerk/backend` bump only. Mirror case: the range's eight
  `requiresSession`/`Policy.allPermissions` lines sit in `SmartAlertsPage.ts` (reads `props.context.requiresSession`,
  which `sessionRequired()` feeds in both builders), its fixtures and the lab entry — no new route gate.
  `apps/ai`'s typecheck adds `mcp-app/tsconfig.json`; `.oxlintrc.effect.json` scopes `apps/ai/mcp-app/**` out of
  the Effect rules; `.oxlintrc.json` tightens the alert-flow import boundaries; `knip.json` lists the mcp-app
  entries (lint, not gated).
- MCP Apps on the self-hosted `/mcp` (PATCHES #29): nothing to port — `MapleAppResource` is registered in
  upstream's `server.ts` (`ui://maple/investigate-v1.html`, `text/html;profile=mcp-app`, the committed
  `maple-app.generated.ts` string), which #29's in-process graph builds; `apps/ai` gains `@maple/cache` at runtime
  (`dispatcher.ts`, `repeat-guard.ts`), a workspace package the bundles step resolves. Hosts without MCP Apps
  support get the text as before. Upstream's MCP suites (`app`, `repeat-guard`, `dispatcher`,
  `search-traces-filters`, `read-only-key`) 100/100 on the MacBook; `bun test apps/selfhost/src` 97/97 (`mcp.test.ts`
  among them). #29's "Browser clients are not supported" stands: the app renders inside the MCP host's sandbox, not
  on Maple's origin.
- Gates — GitHub Actions `selfhost gates`, workflow_dispatch on the staging branch, green run
  https://github.com/NevrLabs/maple/actions/runs/50453723420 at `3056e3a808` (headSha == branch head at dispatch and on the completed run;
  06:20:19–06:33:54Z, attempt 1). Typechecks ×17 green (the backend one now reads test files); bundles step green; suites:
  query-engine host figures and infra 125/125, views chart units + service map 126/126, query-engine-integrations 512/512
  (SQL catalog baseline ✓), backend setup audit + Cloudflare 677 passed / 1 skipped, backend warehouse 294 passed / 571
  skipped (real-CH e2e, env-gated), backend cost 481/481, domain status-page 78/78, status-page package 126/126, backend
  uptime alerts + claim fence + status-pages 171/171, scraper uptime spans 14/14, `apps/selfhost` bun 97 + 2 (status
  bundle), web 6713/6713 (698 files), alerting schedulers 19/19, pollers schedulers 16/16, model provider 131/131, db
  parity 5/5. Bundles step green.
- bun.lock: the green run's `bun-lock` artifact byte-identical to the committed merged lock (sha256 `3bbfec84…`, the same on the
  MacBook's three installs) — no lock commit.
- Deploy notes (owner gate, not done): Postgres 277 → 281, all additive — `smart_alerts_shadow_decisions` and
  `smart_alerts_shadow_state` (tables), `alert_rule_states.last_reported_at`, `smart_alerts_settings` (table) and
  two nullable columns on the shadow decisions, `smart_alerts_shadow_decisions.evidence_json`; no `GRANT`/`SET ROLE`,
  no data-changing statement. ClickHouse 81 → 86: `0082` adds `trace_index` columns and the `span_links` table + MV
  (TTL 30 d); `0083` drops and recreates the four dependency-edge MVs; `0084` adds `metric_catalog.Temporalities`
  and the `metric_resources` table + MVs (TTL 90 d) and recreates the metric/log key rollups; `0085` adds span
  flag/dropped-count and log event columns to `traces`/`logs`; `0086` adds `ai_trace_index` provider/operation and
  recreates its MV. Every `DROP VIEW` is followed by its `CREATE` in the same migration — a gap, not a loss — and no
  raw or rollup table is recreated or re-TTL'd, so `ch-retention` need not rerun (PATCHES #21); the two new tables
  carry upstream's own 30/90-day TTLs, the fork's raw retention. Smart Alerts reads its shadow decisions from the
  opt-in worker's tables; a self-hosted page shows no shadow data until something writes them.
- Leftovers: `selfhost-up-20261203` and `selfhost-homelab-up-20261209` are still on origin (the owner's to delete,
  as in run 25); the fork's lint lane was not re-measured after #3544's oxlint bump (outside the gate).

## Deploy — 2026-12-19 — run 26 on CT130 and Noovoleum — decision of record, then a preflight hold on CT130

Decision of record 06:58Z: Raisal, T3 Code (this Maple thread): "good, go for it.", answering the run 26 report's
"Say the word and I'll run the CT130/Noovoleum rollout as for PR #53". Scope: `selfhost` @ gated head `3056e3a808`
(tip `45e9174a90` = docs on top). CT130 api/alerting/scraper/electric-sync/migrate + web → `3056e3a8` (Actions images,
`selfhost-images.yml` runs 50456887199 noovoleum / 50456889515 homelab, source `3056e3a808`; pulled from ghcr on the
guest), PG 277 → 281 (four additive), CH 81 → 86 (ADD COLUMNs, `span_links` and `metric_resources`, MV recreations; no
re-TTL), ~1 min writer stop; Noovoleum: infra-deploy-docker pin PR (selfhost x7 + web), merge = deploy. Ingest,
collector and status keep their pins as in PR #53 — ingest's inputs changed in this range (`apps/ingest` encodes the
span flags, dropped counts, observed time and event name; CT130 would jump from `up-593f6100`), so that is its own
bump and its own question. Separate, not authorized: a destructive DB restore. Written to talos `STATUS.md`
(`fork-deploy run26-3056e3a8 DECISION OF RECORD 2026-12-19T06:58Z`) and here.

Hold 06:58Z (preflight, before anything was stopped or edited on CT130): Setup Health 35/11 at 06:53:36Z and
06:54:23Z, same IDs and counts on both reads. **New STAT-01 (critical)**: `fresh-probe` sends span kind "Unspecified"
(one span at 2026-12-18 09:30Z; `span-probe` sent one Internal span in the same minute — one-off probes). Growth over
the accepted ceilings: STAT-04 3 (> 2: hermes-gateway + the two probes), RES-02 46 (> 45, unnamed: the item list caps
at 20), LOG-02 3 (> 1: stellarc-gateway, jellyseerr, traefik; zitadel partial). Within ceilings: CFG-ATTR-01 2, ING-01 2,
LOG-01 5, RES-04/05 51, STAT-02 1, TRC-01 1. CT130 pins read: selfhost `7c51b8eb` x5, web `7c51b8eb`, status
`status-07818b05`, ingest/collector `up-593f6100`; PG 277, CH 81. Images dispatched 06:54Z; Noovoleum read-only prep:
origin/main pins = PR #53's, no window in the ledger, SSO valid.

## Deploy — 2026-12-19T07:23:54Z — run 26 on Noovoleum — COMPLETE; CT130 on a preflight hold

Noovoleum went first: CT130's Setup Health preflight (the hold above) still waits for the owner's word, and the
owner's "good, go for it." covered both targets; the company stack's own gate (rehearsal + green checks + no window +
the supervisor's answer) was met. CT130 keeps `7c51b8eb` until that answer.

- Noovoleum (Komodo stack `ucollect-internal-prod-maple`): infra-deploy-docker #226 (head `50fa10a8b4`) squash-merged as
  `2eb41fde5d` at 07:23:54Z — Validate Configuration and Fleet inventory acceptance green, CodeRabbit no findings; the
  supervisor thread (`Recover conversation context #4`) answered "No window … Merge on green" at 07:22:10Z after the
  recreate announcement; `Deploy Infrastructure` run 50459540982 success. selfhost x7 `3056e3a8@sha256:dd05b32a…`, web
  `3056e3a8-noovoleum@sha256:9426b151…` (both pre-staged on the host by digest, image IDs == index digests, arm64);
  ingest `70b4bda4` and collector `57032169` keep their pins. Rehearsal on dump `20261219T070546Z` (`backup --once`,
  checksums OK) with the exact pinned digest: Postgres 277 → 281, 176 → 179 public tables, `migrate_rc=0`; ClickHouse
  schema restored, ledger seeded with the live 81 rows → 86, `apply_rc=0` ("features: all reconciled"),
  `migrate-gate: PASS (no pending)`, `tiering.sql` rc 0, `retention-assert ok tiering.sql (10 tables)`. The first CH pass
  tripped only the storage-policy assert — the scratch lacked the live server's
  `<merge_tree><storage_policy>telemetry</storage_policy>` default, so the migration's two new tables sat on `default`
  there; with it mirrored the rehearsal is clean (`scripts/mac-ch-rehearse.sh` now carries it), and live the new tables
  landed on `telemetry` as the assert requires.
- Rollout 07:25:20–24Z. Acceptance reads 07:25:55Z and 07:30:17Z: 18/18 pins == running, restarts 0; `migrate` exit 0
  (four Postgres migrations, "5 migrations and 0 features applied" on ClickHouse), `migrate-gate: PASS (no pending)`,
  `ch-retention` readback ok; PG 281, CH 86; error-level 0 on api/alerting/electric-sync/status/ingest/collector
  (scraper: two "Maple API unreachable" transport errors at 07:25:26Z, rollout order, as #221); `/health` 200, `/mcp` 401
  with the Bearer challenge (the MCP transport is up on the build that carries MCP Apps), `/internal/model-provider` 401,
  control 404; alerting and poller lanes `ok` on their own schedules at 07:30Z (planetscale, cost_sync,
  cloudflare_analytics among them); freshness 5–12 s. Rollback: revert #226.
- Open: the CT130 cutover (images `maple-selfhost:3056e3a8` / `maple-web:3056e3a8-homelab` are published: homelab run
  50456889515's `smoke arm64` fails at its hard-coded `grep "Noovoleum SSO"` on the homelab bundle — every manifest job
  green, the same step as the #53 homelab run); the ingest bump (this range changed `apps/ingest`; the new span/log
  fidelity columns stay empty until it); the looping `maple-backup-run-770eb2e2db5c` (pre-existing, IT board).
- Records: talos `~/deploy/maple/STATUS.md` (`fork-deploy run26-3056e3a8 NOOVOLEUM COMPLETE 2026-12-19T07:31Z`), the
  Noovoleum ledger (`3056e3a8 … DEPLOYED+VERIFIED`). Prod dump copies deleted from this host and the MacBook.

## Deploy — 2026-12-19T16:06:24Z and 17:07:03Z — the MCP protocol fixes on Noovoleum — COMPLETE; CT130 on the run 26 hold

Two code-only deploys on Noovoleum the same day, both from one owner ask: Executor's new-format `noov-maple` app
(`RemoteMcp.proxy`, Executor `2.0.0-beta.95`) reported Maple as "did not answer as an MCP server", and the owner's word
was to take "whichever is the more proper and least complex to maintain solution". CT130 keeps `7c51b8eb` under the run 26
preflight hold; both commits are upstream PR MapleTechLabs/maple#3555.

- `0a9a66df` — `fix(mcp): answer 2025-11-25 clients in their own revision` (gates 50504524561 green at `0a9a66dfbd`;
  images 50507699991, every job green incl. the arm64 smoke). infra-deploy-docker #228 (head `7ec6a424e7`) squash-merged as
  `f9ff07bd40` at 16:06:24Z after the supervisor's "No window … Merge on green" (16:04:39Z); Deploy Infrastructure run
  50508873275. selfhost x7 `0a9a66df@sha256:842d0726…`, web `0a9a66df-noovoleum@sha256:d3094b4f…`; rollout 16:07:56–16:08:00Z,
  acceptance 16:1xZ clean (18/18 pins, restarts 0, PG 281, CH 86, error-level 0). The Executor side still failed: "did not list
  its tools (failed) (code -32603)". A first image dispatch without `-f source` had rebuilt the workflow's stale default
  (`fbcd319f0c…`, whose collector build is the broken one); harmless — the stacks pin digests — and re-dispatched correctly.
- `b75a2979` — `fix(mcp): answer a 2026-07-28 server/discover with -32022, not an undecodable envelope`. Diagnosis: a packet
  capture of the live exchange on the Noovoleum host (caddy → api:3472; shredded after reading) showed the proxy sending only
  the 2026-07-28 `server/discover` and giving up — Maple coerced the header, routed it into 2025-11-25 as an unknown method and
  answered -32601 in the RpcServer's error envelope, whose `_tag` is an excess property for Effect's own `McpClient`
  ("Invalid JSON-RPC message", no code): a broken server to it, not a revision to fall back from. Reproduced on the MacBook with
  `McpClient.layerHttp({ protocol: v2026_07_28 })` against this server (`ProtocolError` before, `reason.code === -32022` after,
  which Executor's `RemoteMcp.mismatched` accepts). Gates 50511389252 green at `b75a297987`; images 50514015847, every job green
  incl. the smoke. infra-deploy-docker #229 (head `372c99066f`) squash-merged as `fb592b8839` at 17:07:03Z after the
  supervisor's "No window … Merge on green" (17:05:09Z); Deploy Infrastructure run 50515154562. selfhost x7
  `b75a2979@sha256:4c9bcced…`, web `b75a2979-noovoleum@sha256:52a41e84…`; ingest `70b4bda4` / collector `57032169` unchanged.
  Rollout 17:08:31–34Z. Acceptance 17:12:16Z and 17:16:50Z: 18/18 pins == running, restarts 0; `migrate` exit 0 ("0 migrations
  and 0 features applied"), `migrate-gate: PASS (no pending)`; PG 281, CH 86; error-level 0 except the scraper's two
  rollout-order transport errors (as #221/#226, none after); `/health` 200, `/mcp` 401 + `Bearer … scope="mcp:tools"`;
  freshness 1–12 s. Executor side, after: `search noov-maple` lists Maple's tools (142; `unavailableApps` empty), and
  `call tools["noov-maple"].search_traces` returns Noovoleum traces in 0.7 s through the proxy.
- Not settled by this: the MCP Apps surface through Executor's `native` mode — `describe` returns Executor's own
  `{path, description, signature}` and `call`'s result carries no `_meta`, so whether the `io.modelcontextprotocol/ui`
  resource reaches a caller is Executor's rendering path (UsefulSoftwareCo/executor#2584, #2607), not this server's.

## Run 27 — 2026-12-20 — upstream 89480bf567 → 4fc1f572f5 — BLOCKED before the merge: upstream #3542 moved the pollers and alerting wakes to Effect Cluster

Status: **BLOCKED — not merged, nothing staged, nothing pushed but this record.** Last completed run remains 26
(`89480bf567`); `selfhost` stays at `1918b9defe` (docs on gated `b75a297987`) plus this entry. Mirror: origin
`main` fast-forwarded `89480bf567` → `4fc1f572f5`, pushed, read back (the mirror is ff-only and independent of
the merge). Written 2026-12-19T23:1xZ.

- Probe (2026-12-20 06:0x WIB): `git ls-remote` — `selfhost` `1918b9defe` (docs on gated `b75a297987`, gates
  50511389252 green; the MCP protocol commits are upstream PR #3555, not yet merged), `main` `89480bf567`,
  upstream/main `4fc1f572f5`. N = `git rev-list --count 89480bf567..4fc1f572f5` = 22 commits; 5 218 paths across
  the range's history (apps/web 2 649, packages/backend 626, packages/views 477, apps/ai 212, packages/domain 132,
  query-engine 124, apps/api 118); by endpoint diff ≈13.6k files (rename detection skipped): material. Range:
  #3542 Effect Cluster, #3553/#3559 suite pruning and consolidation, #3543/#3545–#3547 wire-keys mappers and
  infra Frame handlers, #3548 50 kit helpers inlined, #3539–#3544 deps (ts 7.1.2, tsgo 0.78.0, oxlint 1.97.0,
  tsrs 7.1.0-rc.3), #3534–#3537/#3550/#3554/#3557/#3558 fixes, #3560 architecture scores, #3561 sidebar.
- `git merge-tree --write-tree --name-only 1918b9defe 4fc1f572f5` (before any worktree): 49 conflicted paths —
  42 content, 7 modify/delete. Groups: generated 2 (the SQL baselines), modify/delete 7, source 9, suites 31.
  The five fork-touched suites upstream #3553 deleted: `apps/ai/src/chat/investigation.test.ts` (#38),
  `apps/web/src/pages/sources/model/kit/snippets.test.ts`, `apps/web/src/pages/status-pages/model/shared/derive.test.ts`
  (#11), `packages/backend/src/services/integrations/planetscale/api-metrics.test.ts` (#33/#35),
  `packages/views/src/lib/infra-chart-units.test.ts` (#28). Source conflicts: `apps/api/src/worker/bindings.ts`,
  `apps/alerting/src/{scheduled,worker}.ts`, `apps/pollers/src/scheduled.ts`, `apps/org-eraser/src/worker.ts`
  (all four: #29's `env-ports-worker`/`chat-sessions-worker` beside upstream's new `cluster-wake` imports),
  `apps/api/src/routes/v2/uptime-monitors.http.ts` (#13 beside #3543), `InvestigationService.ts` (#38 beside
  #3537/#3554, the hard one), `PlanetScaleMetricsService.ts` (#33/#35).
- Staged in a worktree (`selfhost-up-20261220` off `1918b9defe`), five import-only conflicts resolved (residual vs
  upstream == #29's lines), then **aborted** at the finding below; worktree and branch removed. Analysis kept beside
  the receipt as `4fc1f572f5….conflicts.json`, `….forkfiles.json`, `….merge-tree.txt`.
- **The blocker — a runtime contract, invisible to every gate.** #3542 moved per-item work off cron triggers onto
  Effect Cluster entities/workflows hosted by `@effect/platform-cloudflare/AlchemyCloudflareCluster` (Durable
  Object alarms), reached through four new ports read with `Effect.serviceOption` (`PollersClusterWake`,
  `AlertingClusterWake`, `OrgEraserClusterWake`, `ApiClusterWake`): no type requirement, no text conflict, green
  typechecks. Upstream's `POLLERS_SCHEDULE` dropped 16 lanes / 18 ticks (`cloudflare_analytics`, `cost_sync`,
  `planetscale`, `aws_security`, `aws_connections`, `gcp_metrics`, `gcp_security`, `supabase_{logs,insights,discovery}`,
  `search_console`, `vercel`, `railway_metrics`, `fleet`, `fleet_findings`, `pr_review_post_merge`), keeping
  `digest`, `session_checks`, `secret_reseal`, `first_data` and an hourly `cluster_reconcile`; `ALERTING_SCHEDULE`
  dropped the `escalation`, `alertFlows` and `fixVerification` ticks (`status_pages` became its own lane).
  The selfhost has no Cluster: `apps/selfhost/src/alerting.ts` (#19) calls `runScheduled` with no wake and no
  `seedCluster` (both optional trailing params, so it still compiles), so after a clean merge every one of those
  lanes is a no-op. `cron.test.ts` asserts only that the declared crons fire, and no suite builds the selfhost
  graph, so the hosted gate would be green. Lost on CT130 and Noovoleum alike: cloud cost sync (Cloudflare, AWS,
  PlanetScale, Twilio #25, Atlas #22), Cloudflare analytics (#17), PlanetScale inventory + metrics (#33/#35),
  Search Console, AWS/GCP security, Supabase, Vercel, Railway, Fleet, post-merge PR reviews, alert flow runs,
  issue escalations, fix verification, member and Smart Alerts drains, status-page custom domains. `ApiClusterWake`
  falls back to the fork's #6 queue (`VcsSyncQueue`, `review-admission`), so the api needs no port. The sweeps
  themselves survive in `packages/backend` (`CostSyncService.pollAllSources`, `pollAll` ×5, `pollAllOrgs` ×6,
  `pollAllSites`, `discoverAllOrgs`, `runTick` on `AlertFlowRunner`/`FixVerificationTickService`/
  `PrReviewPostMergeService`, `EscalationService.runEscalationTick`); only the Workers' cron wiring and lane
  layers are gone. Upstream ships no non-Cloudflare runner (local-server, CLI: none).
- Not mechanical, so stopped per the charter. **Owner decision needed** before the next sync:
  (A, recommended) the fork keeps the cron model — re-add the 16 poller lanes and 3 alerting ticks as fork-only
  wiring over the surviving sweeps (a new PATCHES entry beside #19; the lane layer graphs have to be rebuilt from
  upstream's deleted factories, ~a day with a per-lane suite in the gate), then this sync on top;
  (B) an in-process cluster stand-in (Postgres alarm table + entity handler execution + the hourly seed into the
  same executor) — parity with upstream's per-ID cadence that a single-process selfhost does not need, new table,
  larger; (C) hold the line at `89480bf567` until upstream ships a non-Cloudflare runner (none planned) — every
  further range compounds in cluster terms.
- Also waiting in the range once the sync proceeds: two PG migrations with snapshots (`error_notification_env_routing`,
  additive; `backfill_json_null_alert_tiers` is an UPDATE — data-changing), the three-way snapshot chain again;
  #3553 retired the SQL baseline (`catalog.sql`, `integrations.sql`, `catalog.baseline.test.ts`) — take the
  deletions, drop `update-sql-baseline.yml` and the gate step's "incl. baseline" label; `bindings.ts` ports
  parity: the four wake ports are `serviceOption`, nothing to add to `ports.ts`.
- Receipt: `~/.local/share/terminus/maple-sync/4fc1f572f582b90ede2b28a938b984c850a67803.md`. Next ticks carry the
  blocker forward without re-running the analysis unless the cluster-wake contract changes (compare
  `git diff 4fc1f572f5..upstream/main -- apps/{alerting,pollers}/src/{schedule,scheduled}.ts
  packages/backend/src/platform/cluster-wake.ts`) or the owner decides.
## Run 28 — 2026-12-20 — upstream 89480bf567 → 9c9deafc32 (per-target work onto Effect Cluster, 690 suites pruned)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261220`; merge `74a7516184`
(parents `da1ee24e4a` selfhost tip + `9c9deafc32`); gated head `717008af9b8d` (eleven follow-ups on top of the
merge; run 50627030160, 23 of 23 steps); `selfhost` fast-forwarded `da1ee24e4a` → `717008af9b8d` and to the docs
commit carrying this entry (gated again on its own head before the line moved). NOT deployed.

- Driver: the owner's answer to run 27's block — **"1. cron bridge it is."** (chat, 2026-12-20).
- Frozen: selfhost tip `da1ee24e4a` (docs `f0cf2fe9e9`, `da1ee24e4a` on gated `c4d8f95818`), upstream
  `9c9deafc329fc48c98e4673a1c386ba4467880ad`, base `89480bf567`; 25 commits. Mirror `main` fast-forwarded
  `4fc1f572f5` → `9c9deafc32` (3 commits), read back.
- Incoming range: 25 commits, PRs #3534–#3565. #3542 takes per-target work off cron (the integration, cost and
  Search Console pollers, post-merge review; fix verification, custom domains, alert flows, escalations, member and
  smart-alert delivery) onto Effect Cluster entities behind `serviceOption` wake ports; #3553 prunes 690 suites
  and retires the SQL baseline; #3543–#3547 (among them the wire-key mappers and the infra Frame handlers); migrations
  `error_notification_env_routing` and `backfill_json_null_alert_tiers`.
- The lane, PATCHES #40: `apps/selfhost/src/cluster-bridge.ts` keeps those jobs running on the selfhost, which has
  no Cluster. `cluster_reconcile` rides the minute tick of both workers, seeded by `alertingSeed` / `pollersSeed`;
  each trigger kind keeps the cron its lane rode before #3542. No upstream file modified. The four wake ports stay
  unbound in `apps/selfhost/src/ports.ts`, which is upstream's own local mode: its fallbacks apply (the alert lane
  drains queued deliveries itself when no wake port is bound).
- Merge: 49 conflicted paths (42 content, 7 modify/delete), all resolved by hand; per-patch outcomes in PATCHES,
  "Upstream merge reconciliation — run 28". `InvestigationService.settleAnomalyTriage` keeps #38's `FOR UPDATE`
  fence on upstream's shape; `uptime-monitors.http.ts` drops #13's two hand-written `tier` lines (upstream's
  `toCamelKeys` carries them); #33's `GotLinkedCursor` stays beside upstream's frame handlers.
- Suites (upstream's file, plus only what the fork added for its own behaviour): a fork test goes back inside the
  describe it was written in, with that describe's own declarations and hooks (30 in place); where upstream no
  longer has the describe it stands after a marker line (27). The five suites #3553 deleted are fork-only files.
  The fork's expectations inside upstream's tests are 24 recorded edits, not hand edits (PATCHES #22's credits
  request and `costSize` rows, the pods summary's `Resource`, TRC-01's `FROM traces`, `investigationPass`, the OIDC
  token's `jti`, a failed filing answering "none"); a fork test never shadows upstream's by a retitled copy.
  Chat sessions: the fork's router answers 404 unless the session's investigation exists in the caller's org, so
  each of upstream's scenarios that expects a session seeds it.
- What the verification caught in source, fixed in the follow-ups: `InvestigationService.ts` lost its
  `AnomalyIncidents` import when upstream's import line won; `PlanetScaleMetricsService.pollOrgById` did not carry
  the refusals #33's read surfaces under upstream's new per-org contract (logged, retried at the next wake); the
  anticipated error identifiers had never been regenerated for the fork's three model-provider errors (now 279,
  the fork's generator; the fork's gate never ran that test — it is in the Mac pass).
- Snapshots: upstream's two new snapshots carry the 16 fork-only entities, `62226b8ddc` → `809e30c76d` →
  `58c7b33fe9` (twice: the second migration changes data only). `db:check` ok, parity ok (MacBook).
- Route table 762 → 764 (`errors.getNotificationPolicy`, `errors.upsertNotificationPolicy`). `bun.lock`
  byte-identical at every pass (sha256 `53da43cc…`, the merge's own).
- Survival sweep (`89480bf567` → `da1ee24e4a`, 199 overlap files): 21 files with a missing fork line — two source
  files explained above, the rest the dropped test edits, each re-applied where the fork's source requires it.
  Files differing from upstream that the fork's delta did not list: exactly five, all this run's (the bridge
  module and its test, the two snapshots, the regenerated identifier list).
- MacBook passes `regen-28` … `regen-28m` (the last ledger asserts `head=` `717008af9b8d`): 24 suite groups green
  (the gate's own plus the suites this merge composed, the whole domain package, the selfhost's 105 bun tests),
  every workspace typecheck clean, an empty tree after regeneration, the selfhost glue typecheck's diff against the
  tip down to its standing set. `regen-28/src` stays as the standing checkout.
- Gate: run 50627030160 green at `717008af9b8d`.
- Deploy notes (read from the migration files; nothing deployed): PostgreSQL — `error_notification_env_routing`
  is additive (two `NOT NULL` jsonb columns defaulting to `[]`: `error_incidents.deployment_envs_json`,
  `error_notification_policies.environment_routes_json`); `backfill_json_null_alert_tiers` changes data, in three
  `UPDATE alert_rules` statements that touch only rules whose `thresholds_json` or `destination_ids_json` is not a
  JSON array (written before tiers existed, or holding a JSON null): one tier built from the legacy severity,
  threshold and destinations, tier destinations repaired, the legacy destination list rebuilt from the tiers. No
  `GRANT` or `SET ROLE`. No ClickHouse migration in the range, so `ch-retention` does not rerun. The backfill is
  undone only by restoring the pre-deploy dump.
- Gate on the docs commit: run 50628043439, 23 of 23 steps, at `bdb3095517`; `selfhost` fast-forwarded to it.
- Follow-ups on the merge: 237f83d5bf fix(run 28): first-pass findings from the merge; bfe20bb9aa fix(run 28): the fork's tests sit back in the describes they; d79da60b0d fix(run 28): whole helpers, upstream's test-db accessor, and; d37af91fe1 fix(run 28): the names the fork's in-place tests use, and th; bfdd244f6c fix(run 28): the fork's describe setup travels with its test; 7ddc021cd5 fix(run 28): a describe's setup stays with its tests; commen; a6238ce35e fix(run 28): upstream's tests under the fork's behaviour; 89dfc37274 fix(run 28): chat sessions seed inside the generator, and on; 95d0c9f2d9 chore(run 28): regenerate the anticipated error identifiers; 9f7d838945 fix(run 28): chat sessions seed each of upstream's scenarios; 717008af9b fix(run 28): the cron bridge test's flow helper is typed as .
- Lessons, now in the skill's reconciliation reference: compose a suite from its three git versions, never line by
  line (a line-level draft put a fork test inside the rewritten one before it); an import ends when its brackets
  close, not at a semicolon; a declaration with an expression body is one statement; a test may carry its title on
  the next line of the call; a describe's setup travels with the tests that use it, whether the fork added it or
  inherited it; a comment is not a statement; when copying a check script, replace a whole SHA and assert the
  token set (a 12-character prefix once produced a 64-hex `expected=`).

## Review — 2026-12-20 — run 28 fork-side delta before deploy (`eeabddb742c5`): independent review HOLD, then SHIP at `0a6d00575cf8`

Owner go to deploy arrived 2026-12-20 in the Maple sync thread ("good. deploy"), naming no target; read-only prep
first, the scope question asked, the review dispatched before any cutover. Model `acpRegistry_devin` /
`swe-2-1-medium`, read-only, the fork cloned by URL at the exact commit; brief = the fork-side delta since each
target's pin, upstream's own commits marked proven. Dispatch 1 died on the provider's rate limit before any
finding (a failed dispatch is not a verdict); dispatch 2 completed. Three rounds, each a new delegate:

**Round 1 on `eeabddb742c5` — Verdict: HOLD.** Nothing was deployed.

- blocker — `apps/selfhost/src/alerting.ts` handed upstream's `runScheduled` the hourly cron for every lane of
  the minute schedule. Upstream takes a lane only when it belongs to the cron it is given, so `alert`,
  `alert_long_query`, `error` and `status_pages` would have been skipped on every fire: no alert evaluation,
  error grouping or status-page publishing, on both deployments — behind a green gate and 24 green MacBook
  groups, with images already published. No suite fired a minute lane through that wiring. Fixed in
  `88b4f43829df`: `upstreamCron(cron, lane)` changes the cron for the bridge lane only; the schedules are built
  by `alertingSchedule()` / `pollersSchedule()`, exported beside it.
- should-fix — the pollers' bridge fire had the minute lane's 110-second budget where the lanes it stands in for
  had 110 seconds to 15 minutes. Fixed in `88b4f43829df`: that fire takes the hourly lane's 15 minutes; alerting's
  minute fire keeps 110 seconds, the budget every tick it absorbed had.
- nit — "post-merge reviews are dropped" was wrong in effect: upstream's `cluster_reconcile` lane runs
  `PrReviewPostMergeService.runTick` itself before it calls the seed (every minute here, every five before
  #3542), and the list it hands the seed never holds one. The comment was wrong; corrected in `88b4f43829df`
  (the comment, PATCHES #40, a test title).
- Leftover, recorded and not changed before a deploy — `apps/selfhost/src/ports.ts` imports `envPorts` from
  `env-ports-worker`, the module upstream's header marks as not for a Bun host. It predates run 28, is upstream
  code the fork does not modify, and has bundled and run through several merges. Candidate for its own patch.
- Leftover, by design — one bridge lane per worker: a slow poller holds up the rest of that fire, where before
  each poller kind had a lane of its own (PATCHES #40).

**Round 2 on `88b4f43829df` — Verdict: SHIP**, the blocker and the budget confirmed resolved; two leftovers:

- should-fix — the regression test walked the schedule builders, not the wiring the entry point fires, so the
  round-1 expression restored at only the two call sites would have left it green. Fixed in `0a6d00575cf8`: the
  `WORKERS` construction moved verbatim into the side-effect-free `apps/selfhost/src/workers.ts`
  (`makeWorkers`), and `cluster-bridge.test.ts` "the wiring the scheduler fires" fires those workers against fake
  upstream modules that record every (cron, lane) handed over: each must pass upstream's own `isLaneOf`, and every
  fired lane hands upstream exactly one call.
- nit — "the list handed to the seed holds integration pollers only" was inaccurate: it also holds cost and
  Search Console triggers. Fixed in `0a6d00575cf8`: it never holds a post-merge review.

**Round 3 on `0a6d00575cf8` (that commit only) — Verdict: SHIP**: the move is verbatim (both call sites unchanged
in argument order and values; the entry point passes the same environment, status option and modules), bundling
clean (type-only imports, no runtime cycle). One nit, fixed in the commit that adds this section: the two
retirement notes still placed the bridge's call sites in `alerting.ts`; they are in `workers.ts`.

Known limits of the wiring test (the reviewer's, none a present miswiring): the same wrong expression at only the
pollers call site is invisible, because the pollers' minute schedule holds the bridge lane alone, for which the
hourly cron is right; the fakes record only (cron, lane), so a wrong environment, status option, seed or later
argument would stay green; a lane removed from a generated schedule is not caught, since the count comes from
that schedule. `fire()` itself (per-lane timeout, no-overlap set, `/health` records) is not under test.

Proof of the fixes (MacBook; the old wiring restored, then the fix): round 1's expression at both call sites —
10 pass / 1 fail, the refused list exactly `alert`, `alert_long_query`, `error`, `status_pages`; the fix — 11 of
11; the whole selfhost suite 108 of 108; the glue typecheck's error set unchanged (52 before and after). Gates:
`50671580479` at `88b4f43829df` and `50675637371` at `0a6d00575cf8`, both 23 of 23.

Images of `eeabddb742c5` skip every real minute lane on the alerting worker and are not deployable; those of
`88b4f43829df` are superseded. Deployment waits for the owner's answer on scope.

## Deploy — 2026-12-21 — run 28 on CT130 and Noovoleum — decision of record; CT130 on a preflight hold (LOG-02)

Owner go, verbatim "go" (2026-12-21, the Maple sync thread), answering the scope question of 2026-12-20 ("Reply go =
CT130 + Noovoleum, accepting RES-02 at 46 for this rollout"). The question named `eeabddb742c5`; the review above
moved the candidate to `c34cde907555`, reported each time. In scope: `selfhost` at `c34cde907555` — the images
`selfhost-images.yml` 50688148507 (noovoleum, 14 of 14 jobs) and 50688151535 (homelab, 13 of 14: its `smoke arm64`
greps the web bundle for a noovoleum-only string, so for that flavor the green `manifest` jobs are the pass); the
live migrations on CT130 (Postgres 277 -> 283, ClickHouse 81 -> 86), each rehearsed first; Postgres 281 -> 283 on
Noovoleum; a bounded recreate. Separate and not authorized: a destructive database restore. Ingest, collector and
status are not bumped.

Preflight on CT130, Setup Health 36 pass / 10 fail at 02:15:52Z and 02:17:01Z — CFG-ATTR-01 2, ING-01 2, LOG-01 3,
LOG-02 2, RES-02 46, RES-04 51, RES-05 51, STAT-02 1, TRC-01 1, STAT-04 1. Every ID is at its recorded ceiling
(RES-02 46 accepted by this go) except LOG-02, 1 -> 2 against a ceiling of 1. Growth on an accepted ID is a hold,
so the CT130 cutover waits for the owner's answer on that exact delta (items: traefik and jellyseerr log without a
trace id; zitadel mostly outside any span). TRC-01 is back at its baseline of 1, after clearing at the earlier
reads, which is not a regression. Noovoleum proceeds under its own merge gate.

## Deploy — 2026-12-21T02:41Z — run 28 on Noovoleum — COMPLETE; CT130 on a preflight hold (LOG-02)

Noovoleum first: the homelab's preflight pair of reads (above) holds its cutover, and a go that covered both
targets lets this stack go first under its own merge gate. Image `c34cde907555`, pinned as
`maple-selfhost:c34cde90@sha256:36c09d8862f2…` (x7) and `maple-web:c34cde90-noovoleum@sha256:93a768b1…`:
infra-deploy-docker #231, eleven lines in `stacks/maple/compose.yml`. Ingest `70b4bda4` and collector
`57032169` keep their pins: ingest's own sources changed in this range, so its rollout is its own.

Before the merge: both images pulled by digest on the host (image IDs equal to the index digests); a rehearsal
with the pinned digest on a fresh backup — Postgres restored at 281 (179 tables), the candidate applied two,
`migrate_rc=0`, 283 after; no ClickHouse migration in this range. Checks on the pushed head green (Fleet
inventory acceptance, Validate Configuration). CodeRabbit did not review the pull request: its limit was
reached. No alert or measurement window open in the stack's ledger.

Merged 02:41:20Z (squash `4b6c44e0804e`); the deploy workflow run, bound to that SHA, succeeded; rollout
02:42:52–56Z. Acceptance at 02:43:06Z, 02:51:18Z and 03:00:41Z: 18 of 18 containers running their pinned image,
restarts 0; migrate exit 0, applied exactly `error_notification_env_routing` and
`backfill_json_null_alert_tiers`; migrate-gate PASS; retention assert OK on 10 tables; ledgers 283 and 86;
error-level 0 except the scraper's two rollout-order transport errors, as on the three previous deploys;
health 200, `/mcp` 401 against a 404 control; every telemetry table 2–20 seconds fresh.

The scheduler after upstream #3542, with the cron bridge (PATCHES #40): the alerting worker's minute fire runs
`alert` (13.9 s), `alert_long_query`, `error`, `status_pages` and the bridge lane, all `ok`. The pollers'
bridge lane takes 0.1–0.3 s off-cadence and 6.9 s at the 03:00 fire, where the five-minute, fifteen-minute and
hourly pollers fall due together, and it is no longer listed on the hourly entries. The PlanetScale metric's
newest timestamp advanced from 02:48 to 02:53 across the 02:55 poll.

Rollback: revert #231. CT130 still runs `7c51b8eb`: its cutover waits for the owner's answer on LOG-02.

## Deploy — 2026-12-21T03:11Z — run 28 on CT130 — decision of record for the LOG-02 hold

Owner answer to the hold question, verbatim "yea  just go" (2026-12-21, the Maple sync thread): LOG-02 at 2 is accepted for
this rollout, and the CT130 cutover to `c34cde907555` is authorized. A fresh pair of Setup Health reads, 03:10:24Z and 03:11:15Z,
is identical to the hold's: CFG-ATTR-01 2, ING-01 2, LOG-01 3, LOG-02 2, RES-02 46, RES-04 51, RES-05 51, STAT-02 1, TRC-01 1,
STAT-04 1 — nothing above the accepted ceilings, no new ID. Accepted ceilings, for this rollout and for later preflights:
CFG-ATTR-01 ≤ 2, ING-01 ≤ 2, LOG-01 ≤ 3, LOG-02 ≤ 2, RES-02 ≤ 46, RES-04 ≤ 51, RES-05 ≤ 51, STAT-02 ≤ 1, STAT-04 ≤ 1, TRC-01 ≤ 1.
In scope on CT130: the Actions images for `c34cde907555`, the live migrations (Postgres 277 -> 283, ClickHouse 81 -> 86) after their
rehearsals, a snapshot, and the bounded recreate. Separate and not authorized: a destructive database restore. Ingest, collector and
status are not bumped.

## Deploy — 2026-12-21T03:25Z — run 28 on CT130 — COMPLETE (both targets now on `c34cde90`)

Image `c34cde907555` from the fork's Actions: `maple-selfhost:c34cde90` for api, alerting, scraper, electric-sync and
migrate, and `maple-web:c34cde90-homelab`, pulled on the guest — image IDs equal to the registry index digests
(`36c09d88…`, `fc22cf2d…`). Ingest, collector and status keep their pins.

Before the cutover: a fresh pair of Setup Health reads identical to the hold's, nothing above the accepted ceilings; a
pre-deploy manifest (`run28-c34cde90-20261221T031522Z`: twelve containers, ledger 277); the ClickHouse rehearsal in
scratch databases on the warehouse — migrations 82 to 86, 67 statements, none failed, the live ledger at 81 before and
after each, every scratch database dropped; the Postgres rehearsal on a hot dump of the live database — restored at 277
(179 tables), the candidate applied six, 283 after; a snapshot of the container (3 min 32 s, `vzdump_rc=0`). Free space on
the root disk: 1.8 GB before the pulls, 1.6 GB after the rollout; about 2.9 GB of unused images stay the owner's deletion
candidates and were not pruned.

Cutover 03:25:29Z to 03:26:42Z: writers stopped, quiesced dump taken, six pin lines rewritten, migrate applied the six
Postgres migrations and five ClickHouse migrations (warehouse ledger 81 -> 86), six services recreated, ingest started —
under 40 seconds of writer downtime. Acceptance between 03:28Z and 03:39Z: the five recreated services run the pinned
images by ID; every untouched service keeps its image and start time (ingest restarted by design); restarts 0; health 200
through the proxy and inside the network; `/mcp` 401 against a 404 control; no error-level line in the api, alerting or
ingest logs, and none in the scraper's after its two "API unreachable" lines of startup order; no incident, notification or
alert delivery since the stop window; Setup Health 36 pass / 10 fail at 03:37:41Z with every ID at its accepted value.

The scheduler with the cron bridge (PATCHES #40), against a baseline taken on the previous image an hour before: the
alerting worker's minute fire runs `alert` (15–18 s), `alert_long_query` (91 ms on an off-minute, 10.2 s on a
five-minute minute — the 10.2 s it took before), `error`, `status_pages` and the bridge lane; the pollers' bridge lane
takes about 190 ms off-cadence and 637 ms at the 03:35 fire; `anomaly`, `maintenance_windows`, `digest` and
`session_checks` keep their cadences, and the hourly entries no longer list the bridge lane. No "Skipping unknown … lane"
line in the scheduler's log. The candidate bundle carries `cluster_reconcile` in 20 places; the previous image in none.

Rollback: restore the pre-cutover override from the backup directory and recreate the six services. The Postgres
migrations are additive or a backfill of malformed rows, and the ClickHouse changes are additive columns and recreated
views, which the previous image ignores. Accepted ceilings for later preflights: CFG-ATTR-01 ≤ 2, ING-01 ≤ 2, LOG-01 ≤ 3,
LOG-02 ≤ 2, RES-02 ≤ 46, RES-04 ≤ 51, RES-05 ≤ 51, STAT-02 ≤ 1, STAT-04 ≤ 1, TRC-01 ≤ 1.

## Run 29 — 2026-12-23 — upstream 9c9deafc32 → 09cf004f09 (the backend split into thirteen layered packages)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261223`; merge `1c52911656`
(parents `f8d714a45d` selfhost tip + `09cf004f09`); gated head `e71104d1a3` (eleven follow-ups on top of the merge;
run 51218822600, 27 of 27 steps); the lock and this entry ride on top and were gated again on their own head before
the line moved. `selfhost` fast-forwarded `f8d714a45d` → that head. NOT deployed.

- Frozen: selfhost tip `f8d714a45dfd80ef40f79183a1097ddab1b5b394`, upstream `09cf004f09f230633291575a9162429010c82759`,
  base `9c9deafc329fc48c98e4673a1c386ba4467880ad`; 91 commits, PRs #3564–#3660. Mirror `main` was already at
  `09cf004f09` when pushed (ff-only, "Everything up-to-date").
- Builders: `fxrun` to fxcompute-01 timed out (connection closed), so every step ran on Actions: the regen workflow
  (new, below) and nine gate runs, each one fixing what the previous run reported (the gate's typecheck now runs every
  workspace before failing, so one run reports every package).
- Incoming range: #3574 splits `packages/backend` into `backend-platform/-testing/-core/-vcs/-integrations/-pr-review/
  -notifications/-errors/-alerting/-observability/-security/-cost/-lifecycle`; #3600 splits the large factories (the api
  service graph, the setup-audit engine, the security-audit store, the query-engine infra handlers, the dashboard's
  list toolbars); #3614 audits factory sizes and backend package layers (`scripts/workspace-layers.test.ts`: declared
  layers, manifests, cycles); #3616 scopes Worker config by capability (44 env keys leave `Env` for config reads);
  #3609 makes the cross-domain hooks required dependencies (`InvestigationAlertHooks`); #3598 code-splits the web
  routes (`RootModel.pageChunkLoad`); #3586 unifies Smart Alerts; four migrations that branch off the alert-tier backfill
  and merge again; ClickHouse 0087 (three error MVs' `MODIFY QUERY`) and 0088 (`traces.DeploymentEnv`, additive).
- Merge: 79 conflicted paths (1 add/add, 27 add/modify, 2 modify/delete, 49 content), all resolved by hand; per-patch
  outcomes in PATCHES, "Upstream merge reconciliation — run 29". The split moved every fork file under
  `packages/backend/src/**`; each was re-pointed the way upstream re-pointed its own (1 531 path mappings from
  upstream's renames), the fork-only modules re-homed (`env-ports-worker`, `chat-sessions-worker` → `backend-platform`;
  the model provider → `backend-core`; the Mongo and Twilio cost providers → `backend-cost`; the Mongo test fixtures →
  `backend-testing`). 154 import statements that upstream's version of a file no longer has and the body never used
  were dropped (149 in the api's `service-graph.ts`, which is upstream's composition root again).
- #37 re-layered: `backend-core` may import only the layers below it, so the generic OIDC signer (`makeOidcSigner`,
  `OidcSigner`, `oidcDiscovery`, `MODEL_TOKEN_SECONDS`, `AwsOidcKeyError`, same tag) moved to
  `packages/backend-platform/src/platform/oidc-signer.ts` and the AWS wrapper re-exports it; the test RSA keys moved to
  `backend-testing/src/testing/oidc-test-key.ts`. The signing key is a config read now (`modelOidcKey`), not an `Env`
  field; the api's `models-oidc.http.ts` reads it as its AWS sibling does. The fork's three services ride their
  domain's composition (`CoreServicesLive`, `CostServicesLive`), not the api graph.
- #16 re-applied inside the split engine (`types.ts`, `helpers.ts`, `classifiers.ts`, `checks-telemetry.ts`,
  `checks-traces.ts`; all eight call sites of the fork's three helpers present); the first gate run caught LOG-02's
  pass missing its native note. #37's sandbox fee lives in `backend-security/.../security-audit-spend.ts`.
- #38: the settle path writes through upstream's `alertHooks.setAnomalyTriageStatus`; the fork's badge-reading cases
  provide `settlingHooks`, a test layer performing the Live layer's write, where upstream's take the noop.
- #40: upstream's new `ai_outbox_wake` minute lane dispatches through `AlertingClusterWake` (unbound here, a no-op) and
  lists the triggers #40's minute `cluster_reconcile` seed already runs; nothing ported.
- Snapshots: upstream's four new migrations branch off the backfill (`error_notification_policy_scoping`,
  `probe_revisions`) and merge (`merge_probe_and_error_policy_migrations`, empty SQL). Both roots were relinked onto
  the fork's recomputed backfill id `58c7b33fe9`, the 16 fork-only entities written into all four, ids recomputed in
  order (`900502cc95`, `dcae24eb82`, `a3a601f7de`; leaf `194a2ac041`; 2 871 entities at the leaf). Parity green (gate).
- Route table 764 → 767 (`authSession.mcpOAuthAuthorizationApprove`, `errors.detachIssueFingerprint`,
  `errors.unlinkIssuePullRequest`, `integrations.github*` ×5, `setupEmail.send`, `orgClickHouseSettings.applySchemaStatus`,
  `queryEngine.*Infra*` ×13, `deviceCredentials.attestationChallenge`, `chatIntegration.startChatIdentityLink`,
  `probes.config`, `probeReports.report`; the regenerated file is the generator's one-line rows). Policy: every
  allowlisted id and group still exists; the viewer-read groups carry no PUT/PATCH/DELETE.
- `.github/workflows/selfhost-regen.yml` (new): a push that touches the file runs it on its own branch (the fork's
  default branch is the mirror), it builds the SDK, regenerates the route table and the kit index, and commits them
  back (run 51202109928 → `a5bd5593fb`; a first run failed on the kit index's old path and an empty `REF`).
- `gates.yml`: typechecks the thirteen packages where it typechecked the monolith, runs the backend suites from their
  new homes (core: org + warehouse; lifecycle: setup audit; integrations: Cloudflare, the signer, PlanetScale; cost;
  alerting: the fence, status pages, the monitor tier), adds the pass fence, the chat runtime's fork cases and the
  audit's grants, runs the status-page suite's node project (upstream added a Chromium project the runner has no
  browser for), and reports every workspace's typecheck before failing.
- What the gate caught, fixed in the follow-ups (each a commit on the branch): the OIDC key off `Env`; the
  warehouse-stub test's layer without the capability configs (`EnvTestLive` carries them); `fake-aws`'s re-export was
  not a local binding; the fork's services missing from upstream's composition root; the hooks a required dependency
  (five fork cases); `AnomalyIncidentId` dropped from an import; `InvestigationAlertHooksLive.test.ts` and
  `resources/env.test.ts` reading `envPorts` from the module the fork emptied (re-pointed at the twin); the fleet
  band is boxed by default (`FLEET_BAND_BOXED`, its `className`, gone); `pageChunkLoad` in the root model; the OG
  renderer an Effect (`makeOgRenderer` returns `Effect<OgRender>`, the Bun variant rebuilt on `cachedRecoverable`);
  `Schema` dropped from the investigation suite's import; upstream's new stop-the-displayed-turn scenario without the
  investigation the fork's session id must name (seeded, as every other scenario).
- `bun.lock`: the merge had kept the fork's lock (still `@maple/backend`); the gate's `bun install` regenerated it
  (`lockfileVersion` 2 under the pinned bun; the split packages; a few third-party patch bumps — PGlite 0.6.4, babel
  7.29.20, astro 0.14.1 — all under the green suites). sha256 `4f62e644…`, committed from the green run's artifact.
- Survival sweep (`sweep-mapped.py`, `9c9deafc32` → `f8d714a45d` → `09cf004f09`): 163 overlap files, 301 fork lines not
  found verbatim — 60 specifier rewrites to the split packages, the rest relocations (setup-audit → the split modules,
  the security-audit store → spend/views, `aws/oidc` → `platform/oidc-signer`, `service-graph` → `layers.ts`,
  `query-engine.http` → `query-engine-k8s-infra.ts`, `ListView` → `ListToolbar`, `UptimeMonitorsService` →
  check-folding and `Option.match`), superseded test edits (`app.test.ts`, `stateless-http.ts`), and semicolon-style
  imports. Files differing from upstream that the fork's delta did not list: this run's (the regen workflow, the
  signer, the test key, the four snapshots, the regenerated route table, the lock).
- Gate: run 51218822600 green at `e71104d1a3` (27 of 27). The lock + entry head gated again before the fast-forward.
- Deploy notes (read from the migration files; nothing deployed): PostgreSQL — `error_notification_policy_scoping`
  is additive (`error_incidents.triggering_scopes_json` jsonb `[]`, `error_incidents.notification_dispatched` boolean
  `true`, `error_notification_policies.{environments,exclude_environments,service_names,exclude_service_names}_json`
  jsonb `[]`, all `NOT NULL` with defaults); `probe_revisions` and `probe_reports` are new tables (primary keys
  `(org_id, service, environment, revision)` and `(org_id, service, environment, instance)`, one btree index on
  `probe_reports (org_id, reported_at)`); the merge migration is empty. No `GRANT` or `SET ROLE`. ClickHouse: 0087
  changes three error MVs' queries (new rows only), 0088 adds `traces.DeploymentEnv` (computed default). Neither
  recreates a raw or rollup table, so `ch-retention` does not rerun. The migration is undone only by restoring the
  pre-deploy dump; the new columns and tables are ignored by the previous image.

## Run 30 — 2026-12-23 — upstream 09cf004f09 → 6c89019d8c (PlanetScale read-only, webhooks optional; alchemy recordDeploys docs)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261223-2`; merge `e9db358d06`
(parents `ba4016e7d2` selfhost tip + `6c89019d8c`), which is the gated head (no follow-ups; run 51228286055, 27 of 27
steps). `selfhost` fast-forwarded `ba4016e7d2` → `e9db358d06`. NOT deployed.

- Frozen: selfhost tip `ba4016e7d230c22c5f484d33b96001d8b7ece7be`, upstream `6c89019d8c54722994713935212b2e1ca396f3fa`,
  base `09cf004f09f230633291575a9162429010c82759`; 2 commits (#3661 landing docs for `recordDeploys`; the PlanetScale fix).
  Mirror `main` pushed `09cf004f09` → `6c89019d8c` (ff-only, read back).
- Merge: clean — `git merge-tree --write-tree` exit 0, 0 unmerged paths, none of the 16 files among the fork's 509
  touched files (`comm -12` empty). The fix drops `organization:write_databases` from the default OAuth scopes, makes
  webhooks optional (`needs_reauthorization` is the read-only normal) and rewords the setup steps, states, view and the
  v2 descriptions; no schema shape, route (`HttpApiEndpoint` diff empty), migration, schedule, env or session-wire file
  in the range, so the route table needed no regen. PATCHES #33's PlanetScale code (`PlanetScaleMetricsService`,
  `api-metrics`, `planetscale-infra`) lives in other files and reads only: the scope change does not reach it.
- Survival sweep (`fork-survival-sweep.sh 09cf004f09 HEAD 6c89019d8c`): 16 range files, 0 MISSING lines. The range's 60
  added web lines carry no `isClerkAuthEnabled` / `Policy.allPermissions` gate.
- Gate: run 51228286055 green at `e9db358d06` (27 of 27). `bun.lock` artifact sha256 `4f62e644…` byte-identical to the
  committed lock — no commit.
- The run-29 range re-read for the deploy decision (nothing of it is new in this range): #3647 adds `smartAlertsUnscored`
  to `LANE_TICKS.cluster_reconcile`, which #40's cron bridge fires every minute on both workers. Its layer
  (`SmartAlertsShadowService.layer` → `PaidOrgs` → `AutumnClient`) is deliberately not a layer failure without
  `AUTUMN_SECRET_KEY`; the tick never calls billing — it resolves `smart_alert` incidents for orgs whose
  `SmartAlertsShadowState` report is stale, an empty set on the selfhost (no `apps/smart-alerts` worker in the image
  set), so it is one empty SELECT per fire. `laneProgram` runs a lane's ticks in order with `Effect.forEach`, and every
  tick is `Effect<void, never>`, so a failing one cannot starve the bridge seed. `aiCardGateOf`'s server gate
  (`AiCredits`) predates this range (present at `c34cde90`). 64 env names first appear in the run-29 range and none is
  set by the selfhost compose: every one is an optional config read (the five in upstream `Env.ts` included, e.g.
  `MAPLE_INGEST_KEY_DECRYPTION_KEYS` is `optionalRedacted`); all 48 names the compose sets are still read by the new tree.
- Deploy notes (both targets on `c34cde90`, run 28; nothing deployed): PostgreSQL 283 → 287 —
  `error_notification_policy_scoping` (additive columns with defaults), `probe_revisions`, `probe_reports` (new tables),
  `merge_probe_and_error_policy_migrations` (empty SQL); 0 data-changing statements, no `GRANT` / `SET ROLE`.
  ClickHouse 86 → 88 — 0087 `ALTER TABLE … MODIFY QUERY` on three error MVs (new rows only), 0088
  `traces.DeploymentEnv` (`ADD COLUMN`, computed default). Images for this head are not built (`selfhost-images.yml`
  last ran at `c34cde90`), and the fork-side delta since that pin (`1c52911656` with its thirteen follow-ups, then this
  merge) has had no independent review yet. No unanswered hold: CT130's ceilings stand as recorded for run 28.

## Review — 2026-12-23 — runs 29 + 30 fork-side delta before deploy (`e9db358d06`): independent review SHIP

Owner's decision 2026-12-23 ("Prepare only: independent review → images → UI before/after screenshots, no live
change; you decide on the screenshots"): review and images, no cutover. Model `hermes` / `dv/swe-2-1` (SWE-2.1; the
`acpRegistry_devin` instance listed no model at dispatch), read-only, the public fork cloned by URL at the exact
commits; brief = the fork-side delta since `c34cde90` (merge `1c52911656`'s 138 hand-resolved hunks, the thirteen
follow-ups, merge `e9db358d06`), upstream's own commits marked proven. One round, completed.

**Verdict: SHIP** — no blocker, no should-fix, two nits; the candidate did not move.

- nit — `apps/web/src/pages/service-map/ServiceMapPage.ts:199` keys `grantsOf` off `isClerkAuthEnabled`
  (`!isClerkAuthEnabled ? Policy.allPermissions : …`) instead of the fork's viewer rule, so a viewer session sees the
  `service_map:edit` customize controls on that page; the writes themselves are refused at the gate (deny-default for
  non-GET). Present at `c34cde90` too (line 189 there), so not this range's regression. Known and left before a
  deploy; candidate for its own patch: thread the `requiresSession` flag into that page's `grantsOf` as the sibling
  pages do.
- nit — commit `ae71a80737`'s message quotes the lock as `sha256 4f6264af…`; the blob is `4f62e644…` (verified: the
  blob at that commit and at `e9db358d06` hash identically). Text only; history left as is.
- Verified by the reviewer and re-checked here: the fork glue (`gate.ts`, `session.ts`, `workers.ts`, `api.ts`)
  byte-identical across the merge and the other glue differing only in import specifiers; #16, #37, #38 and #33
  survive; every dynamic import in the glue resolves; the ports the selfhost omits are all consumed optionally; no new
  required config read in the range (`Env.ts` 35 → 15 `MAPLE_*` keys); the session HKDF derivation unchanged; the lane
  diff since `c34` is exactly `ai_outbox_wake`; the trigger unions unchanged; the migrations additive as recorded
  below; 0088's column is `requiredForIngest: false`, so the unbumped ingest cannot skew; the snapshot chain ids exact;
  the route table 767 rows, duplicate-free; no secrets in the range's added text.
- Objections it raised: not all 138 files read hunk by hunk (priority patches verified semantically, the glue diffed
  whole); `workers.ts` passes `undefined as any` for `chatSessions` and relies on default-parameter positions —
  byte-identical to `c34`, the signatures unmoved, type-only.
- Its note on the public repo: the deploy entries name the targets by name (the fork's standing convention).

## Images — 2026-12-23T03:04Z — `e9db358d06` published in both flavors; not deployed

`selfhost-images.yml` dispatched twice for source `e9db358d06` (the gated head; the docs commits on top change no
image). The selfhost image is rebuilt per run, so each flavor's run has its own `maple-selfhost` index digest — pin
per target from its own run. The tag `maple-selfhost:e9db358d` now resolves to the noovoleum run's list (pushed
last); the pins are by index digest, not by tag.

- homelab, run [51234160179](https://github.com/NevrLabs/maple/actions/runs/51234160179) — every build job and
  manifest green; the run's conclusion is `failure` only because `smoke arm64` asserts the noovoleum bundle
  (`grep -lF "Noovoleum SSO"`, the `10.100.1.68:3474` ingest URL) while only the image tag follows `$FLAVOR`.
  `nginx -t` passed before it, the same selfhost image passed the noovoleum smoke, and the web build job's own
  sign-in-button and homelab-URL guard passed. Index digests (each read back from the registry: the manifest
  request for the digest returns it with the run's amd64 and arm64 children):
  `maple-selfhost:e9db358d@sha256:300fad6cc4462b735364c96b762190607f64a34200d91ddc1a4b5cd3ac514e91`
  (amd64 child `f269689a9537…`),
  `maple-web:e9db358d-homelab@sha256:d57f89a840bd3c97e1a0feee580dc11163e9f968c0802a4bf4ca44ad3889c372`
  (amd64 child `2984b40e4d37…`; pulled on CT130 by this digest — `Id` equals it, linux/amd64)
  (also built, not to be pinned: `maple-ingest:e9db358d@sha256:5c2a0ddb9f859b0e06bdac39243e05c3bf96abea65219598fa4cb068a75fa13f`,
  `maple-otel-collector-selfhost:e9db358d@sha256:224ddab1b29ee484bda9f5d35146a947ffb07108159f7b2ed92c26777b9d349b`).
- noovoleum, run [51234165279](https://github.com/NevrLabs/maple/actions/runs/51234165279) — green including
  `smoke arm64`. Index digests (what the tags resolve to now):
  `maple-selfhost:e9db358d@sha256:020671ea19b573657bcb3eae9021888e48b202f1774a3ec7b0414b8a27a12e66`
  (amd64 child `b4ab285a0115…`),
  `maple-web:e9db358d-noovoleum@sha256:f60d1c2fb0781a616fc6ec4f6a51c29b09cd9898738643451e745e5210d4c6ec`
  (amd64 child `7afd7ef052d3…`).
- Correction, same day: this entry first recorded the per-platform children — the `Name: …@sha256:` lines under
  each tag in the manifest job's log — as the digests. The index digest is that job's `pushing sha256:…` line and
  equals the tag's `Docker-Content-Digest`; a pull by a child digest yields that platform only (the first pull of
  `1c811b45…` brought an arm64 image onto the amd64 guest: `exec format error`).
- Leftover: the smoke's flavor-specific greps (a fork-only workflow fix; it moves nothing until the next image run).
- The rendered UI acceptance had no builder at that hour (MacBook and fxcompute unreachable, no docker on the control
  host, talos 97% full); it ran on CT130 instead — the next section.

## UI gate — 2026-12-23T10:25Z–10:55Z — runs 29 + 30 web, before/after on CT130 (owner go: "yea sure go"); nothing deployed

Owner go for the CT130 route after the first ask timed out. Builders stayed down, so the candidate web ran beside
the live stack on the guest: `uigate-web` (`maple-web@sha256:d57f89a8…`, index digest, amd64) behind `uigate-proxy`
(caddy with a copy of the live Caddyfile — `:8099`, default route to `uigate-web:80`), both on `maple_default`,
published on the LAN IP only; api, electric-sync, status and ingest were the live services. "Before" = the live web
`c34cde90` through the live caddy. Both were reached from the control host through an ssh tunnel; the session was
minted the `health.sh` way and placed into the web's `sessionStorage` (`maple.self_hosted.token`) — no password
through the browser, the token never displayed, its file shredded and both origins' storage cleared afterwards.

- Captures: 30 PNGs, 15 labelled before/after pairs — 11 pages at 1440×900 (overview, services, infra, traces,
  errors, alerts, cost, dashboards, sources, settings, sign-in) and 4 at 390×844 CSS (overview, services, alerts,
  errors; PNG 780×1688). Local `~/.local/share/terminus/maple-ui-gate/run30/` (`manifest.json`: sha256 per file,
  entry chunk, text length, probes), copied to talos `~/deploy/maple/verify/shots/run30-ui/` (48 files, aggregate
  sha256 of the sorted sha256sum list `9c8d334df3305772ff55…`, equal both ends).
- Integrity: entry chunks differ as expected (`index-CuPpg4P7.js` → `index-BWnpUznR.js`); 0 JS errors and 0
  load-error markers on all 30; every page settled; fork surfaces intact (Infrastructure sub-pages, Settings tabs,
  Sources grouping, "Sign in with Zitadel" on sign-in; no homelab URL in the bundle). Limits: the session was root
  (the viewer role is not exercised), and "after" is the new web against the current api.
- What changes, as rendered: Overview relaid out (#3653: services and infrastructure health wide, cost in a rail,
  host band boxed, an "Explore the service map" line; on the phone the firing title truncates); Services adds status
  badges and a summary line (the same 68 rows and 106 service links before and after — the shorter DOM text is the
  charts no longer emitting point labels); Errors sorts by Impact by default (#3615) and leads rows with the
  message; Alerts shows a Maple AI strip and renames "Rules that can't fire…" to "Blind spots"; Traces moves the
  search under a subtitle and expands the Analyze group (Logs, Metrics, Replays, Product analytics, Agent sessions,
  MCP servers); Cloud cost relabels its stat cards; Dashboards, Sources and sign-in are unchanged.
- Finding for the owner — **the Alerts inbox carries a non-dismissable "Maple AI Alerts · Waiting for first report ·
  Recording only. Add a destination to start alerting · Enable alerting →" strip on every load.** Mechanism: upstream
  `apps/web/src/root/shell/state.ts` — "Maple AI Alerts is always on": `canReadSmartAlerts` is true whenever Clerk
  auth is off, and `hasSmartAlerts` follows it; `view-body.ts` mounts `MapleAiInboxStrip` (no dismiss control)
  whenever `hasSmartAlerts`. No `apps/smart-alerts` worker runs on the selfhost, so the report never arrives and the
  strip never clears; it sits 86 px above the incidents on desktop, pushes them below the fold on the phone, and
  "Enable alerting" leads to a page that cannot work here. The same class as the review's service-map nit (no Clerk ⇒
  everything on). Smallest fix: in the fork, `canReadSmartAlerts` is false when Clerk auth is disabled (the false
  paths are live upstream code, for orgs whose plan ended). Not applied: a new patch, and it moves the deploy
  candidate; the owner's decision is pending.
- CT130 left as found: both containers removed, the Caddyfile copy removed, port 8099 closed, live services' uptimes
  and the compose, Caddyfile and `.env` mtimes unchanged, health 200. Kept on purpose: the candidate web image
  (135 MB, for the cutover); disk 1.4 GB free. The minted session is stateless (no revoke route) and expires
  2026-12-23T22:26Z.

## Deploy — 2026-12-25 — runs 29 + 30 with PRs #54 to #57 (`cc258ec0`) on CT130 and Noovoleum — COMPLETE

Source `cc258ec09212`: gated head `0936d49a6c` (`selfhost gates` run 51717980251), identical tree after the merge of #57.
Images: `selfhost-images.yml` 51719190933 (homelab; `smoke arm64` red on the noovoleum-only grep, as before) and
51719241646 (noovoleum, green). Index digests: homelab selfhost `569407521c1c…`, web `c3dbe6976241…`; noovoleum selfhost
`54c487fb5096…`, web `8b24e193bbef…`. Ingest, collector and (CT130) status keep their pins.

**CT130**, cutover 04:54:41Z to 04:55:30Z: owner go, with RES-02 at 47 and STAT-02 at 2 accepted. Snapshot first; PostgreSQL
283 -> 287 and ClickHouse 86 -> 88, both rehearsed (0087's new queries gave the same rows as the old ones on 5,000 live error
spans). It waited about 30 minutes for the host's disk: another job was moving containers on it. One alerting minute (05:06Z) failed
on a PostgreSQL connection timeout under the same disk load and recovered on the next tick. Read in a browser: Overview, Alerts,
Errors, Proxmox, Members, the malformed sign-in link. Accepted ceilings: CFG-ATTR-01 <= 2, ING-01 <= 2, LOG-01 <= 3,
LOG-02 <= 2, RES-02 <= 47, RES-04 <= 51, RES-05 <= 51, STAT-02 <= 2, STAT-04 <= 1, TRC-01 <= 1.
Rollback: `compose.override.pre-feature.yaml` in `run30-cc258ec0-20261225T035529Z`, then recreate the six services.

**Noovoleum**, infra-deploy-docker #260 (squash `d84f70c979`), merged 05:24:23Z, migrate 05:25:56Z. Rehearsed on the structure
of the 2026-12-24T18:15Z backup: 283 -> 287, 86 -> 88, gate PASS, retention assert OK. Accepted through Maple's own read tools:
the six services on `cc258ec0`, no restart, no error-level line, no open incident, telemetry seconds fresh. The ledgers were not
read directly there; the services start only after `migrate` succeeds. Rollback: revert #260.

## Run 31 — 2026-12-27 — upstream 6c89019d8c → 18437f6a99 (anomaly detection removed, the audit admission on funding plans, CI jobs on their own queue)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261227`; merge `dd99cf9f55`
(parents `4884d7c41b` selfhost tip + `18437f6a99`); on top of it the regen commit, three gate fixes, the gate step
with the PATCHES reconciliation and the lock — gated head `51f970093f` (run 52034838551, 28 of 28 steps). `selfhost`
fast-forwarded `4884d7c41b` → that head; this entry rides on it as a docs commit. NOT deployed.

- Frozen: selfhost tip `4884d7c41b27f7cd50ce5ce63479ee98c1786e5c` (runs 29 + 30, PRs #54–#57, deployed as `cc258ec0`),
  upstream `18437f6a99f42b327984e694a8b3621f2c90ad5b`, base `6c89019d8c54722994713935212b2e1ca396f3fa`; 98 commits
  (PRs #3664–#3784), 2031 files (+78.1k/−29.1k). Mirror `main` pushed `6c89019d8c` → `18437f6a99` (ff-only, read back).
  The four PR heads merged since run 30 each carried a green gate (#54 `a84173ba66`, #56 `8b71415162`, #57 `0936d49a6c`).
- Incoming range: #3784 removes anomaly detection (breaking: the alerting `*/5` `anomaly` lane, the `/v2/anomalies`
  group, the anomalies page; `AlertRuleModel` keeps the kind as "no longer supported"); #3683 rebuilds the security
  audit's admission on funding plans (`held`, `creditsLeftUsd`/`role`/`expectedUsd`/`keep`, an advisory lock, live
  progress, `interrupted` runs); #3720 gives finished CI jobs their own `VcsCiQueue`; #3723 starts a review with a bug
  hunt on a stronger model (`resolveTurnModels`, `makeHuntedTurn`); #3782 effect-orm 2.0.0 (an int8 past 2^53−1 is
  refused on write and on read; null to a nullable JSON column stores SQL NULL; no schema change); #3716 / #3718 the
  logs `DeploymentEnv` column and the GCP hourly rollup; #3684 / #3685 / #3687 drop esbuild, Paraglide, oxc-minify and
  five small libraries; `CH.avgIf` renders as `avgIfOrNull` under `ifNull(ifNotFinite(…), 0)`. Schedules: the pollers'
  `first_data` moves to `*/5`, `security_overdue` takes its own hourly lane, `warehouse_quarantine` is new (`*/15`);
  the bridge's schedules spread upstream's tables, so the lanes arrive without a port and `cluster-bridge.test.ts`
  checks every (cron, lane) against them.
- Merge: 17 conflicted paths (15 content, 2 modify/delete — `apps/web/src/pages/anomalies/fixtures.ts` and
  `InvestigationAlertHooksLive.test.ts` deleted upstream, taken). Per-patch outcomes in PATCHES, "Upstream merge
  reconciliation — run 31": #6 gains the `vcs-ci` producer port (a `yield*` port upstream's `VcsSyncQueue` now
  requires; without it the api graph and the durable consumer fail to build — `ports.test.ts` pins all three lanes to
  one producer); #37's waived-fee re-charge re-expressed inside #3683's admission (`admissionRoom`, `held`); #38 keeps
  the pass fence and drops the anomaly-triage settle with #3784 (six badge cases removed); #14's liveness line rides
  upstream's `entered`; #4/#5 import upstream's `session-storage`; #33 keeps `env-ports-worker`. The anticipated-error
  identifier list merged as the exact union of both sides (277, sorted, no duplicate).
- Snapshot: upstream's `security_audit_reserved_funds` pointed at upstream's id of the merge snapshot the fork
  recomputed; relinked onto the fork's leaf `194a2ac041` with the 16 fork entities appended — head `9022acab90`
  (the leaf; 2 874 entities). Parity green (gate).
- Route table 767 → 759 (the eight `anomalies.*` routes; `selfhost-regen.yml`'s push-triggered run 52029829076
  committed `8bed505230`; its dispatched twin 52029844379 failed only at its own push, non-fast-forward behind it —
  kept as evidence). No allowlisted id lost.
- Survival sweep (`fork-survival-sweep.sh 6c89019d8c 4884d7c41b`): 89 overlap files; 123 MISSING lines, all in the
  nine hand-resolved files — the anomaly-triage settle and its tests (#38, superseded by #3784), `held` replacing
  `spend_limit_reached`, the re-charge moved into `admissionRoom`, the stubs on `aiCreditsFrom`, the import
  rewrites — and nothing MISSING in an auto-merged file.
- Gate: 52030403413 failed at the `apps/security-audit` typecheck (a stray comma in a credits stub), 52030959271 at
  the same workspace (a duplicated provider import; `invocationOf`'s `admit` still typed by agent id), 52031718470
  at the PlanetScale infra suite (two pins on `avgIfOrNull`, the same gated average); 52032428771 green at
  `374d4acca5` but without the backend-security step (the first `gates.yml` edit had not landed); 52033612819 green
  at `17dae380a0` with it; the lock committed from its artifact; 52034838551 green at the gated head `51f970093f`
  (28 of 28 steps). Typechecks ×32. Suites: query-engine infra 41; views node 2; query-engine-integrations 89;
  backend-core org + warehouse 330 passed / 1 skipped; backend-lifecycle 41; backend-integrations 45; backend-cost
  209; domain status-page 28; status-page 29; backend-alerting uptime + fence + status pages + monitors 60;
  backend-errors 12; apps/ai fork cases 42; apps/security-audit 48; backend-security security-audit 54 (new step);
  scraper 7; selfhost `bun test` 114 pass / 0 fail, status bundle 2 pass; web 1616; alerting 12, pollers 9,
  ai-platform 53; db parity 5.
- `bun.lock`: the merge kept the fork's lock; the gate's plain `bun install` pruned the 57 entries upstream dropped,
  added five rolldown wasm bindings and bumped effect-orm to 2.0.0 and rolldown to 1.6.0 under the manifests —
  committed from the green run's artifact (sha256 `323d0ee4…`); the final run's artifact is byte-identical to it.
- Deploy notes (both targets on `cc258ec0`, runs 29 + 30 + PRs #54–#57; nothing deployed): PostgreSQL 287 → 288 —
  `security_audit_reserved_funds`: `security_audit_org_reservations.role` (text, nullable), `.estimated_usd` (double
  precision, nullable), `security_audit_runs.reserved_usd` (double precision, `NOT NULL DEFAULT 0`); additive, 0
  data-changing statements, no `GRANT` / `SET ROLE`. ClickHouse 88 → 90 — 0089 `logs.DeploymentEnv` (`ADD COLUMN`,
  computed from the resource map, nothing rewritten); 0090 `gcp_metrics_hourly` (a new AggregatingMergeTree table
  with two views and a chunked 90-day backfill of the `gcp.*` series from `metrics_sum` and `metrics_gauge`, TTL
  90 d; empty where no GCP poller runs). Neither recreates a raw or rollup table, so `ch-retention` does not rerun.
  What changes at the images: anomaly detection is gone (existing anomaly rules read "no longer supported"; the
  `anomaly_*` tables stay in Postgres, unused); an audit is refused at start unless the org's limit can fund a whole
  audit (`minimumRunUsd`), and an agent the remaining money cannot cover is held instead of ending the run;
  effect-orm 2.0.0 refuses an int8 past 2^53−1. New env: `MAPLE_REVIEW_HUNT_MODEL_OPENROUTER` (optional; the hunt
  sits behind the `reviewBugHunt` flag). Images for this head are not built (`selfhost-images.yml` last ran at
  `cc258ec0`), and the fork-side delta since that pin (this merge and its follow-ups) has had no independent review
  yet. No unanswered hold: CT130's ceilings stand as recorded for run 28.
- Leftovers named, not deleted: `selfhost-up-20261203` on origin, and the `wt/sync29` worktree on
  `selfhost-up-20261223` (runs 21 and 29, both complete).

## Run 32 — 2026-12-30 — upstream 18437f6a99 → ac738508a9 (configurable status-page incidents, Uptime/SLOs/On-call nav, the PlanetScale inventory per database)

Status: **COMPLETE — merged, gated (Actions), pushed.** Staging branch `selfhost-up-20261230`; merge `3748b7b604`
(parents `a45573ff78` selfhost tip + `ac738508a9`); on top of it the hosted regen commit, two gate fixes — gated head
`97bb618d0d` (run 52661078939, 28 of 28 steps). `selfhost` fast-forwarded `a45573ff78` → that head; this entry rides
on it as a docs commit. NOT deployed.

- Frozen: selfhost tip `a45573ff788d32d2522730570c1a9a3f113836eb` (run 31's docs tip; gated head `51f970093f`),
  upstream `ac738508a92b0b71462e88b7ed8a4957774eb8de`, base `18437f6a99f42b327984e694a8b3621f2c90ad5b`; 36 commits
  (PRs #3786–#3849), 777 files (+79.0k/−4.3k); `apps/web/src` 359 M / 30 A, no UI-framework move. Mirror `main`
  pushed `18437f6a99` → `ac738508a9` (ff-only, read back).
- Incoming range: #3816 "a wide pass of small product fixes" (the Cloudflare AI Gateway source snippets, a PlanetScale
  inventory that fails per database and keeps the last known branches, `heldUrl` on the root model);
  #3831 configurable automatic incidents (`status_pages.auto_incident_template` — title, message, impact, delay —
  claim rows in `status_page_auto_incident_openings`, a repair sweep keyed on the delay, `status_page_component_daily`
  kept days); Uptime, SLOs and On-call as their own nav rows (#3849, `showsOnCall`); the Users overview; alert deliveries
  recorded as skipped; `agent_feedback.done_at/done_by`; an iOS typecheck script; docs. Schedules untouched
  (`apps/{alerting,pollers}/src/{schedule,scheduled}.ts` not in the range; the cron bridge keeps its lanes). No
  wire/port surface in the range (`packages/auth`, `backend-platform/{Env,bindings}.ts`,
  `apps/api/src/worker/bindings.ts`, `apps/electric-sync/src/config.ts` untouched; `vcs-sync-dispatch.ts` gains a
  `not-started` reason literal only). No dependency change (`apps/cli`'s test script only), `bun.lock` and bun 1.4.5
  unchanged.
- Merge: 7 conflicted paths (6 content, 1 add/add on `snippets.test.ts`). Per-patch outcomes in PATCHES, "Upstream merge
  reconciliation — run 32": #11's minor-impact rule re-expressed on upstream's template (`page.informational &&
  impact !== "none"` → `minor`; a `critical` page and a `none` page pin it); #3/#18/#25/#26 keep the fork's senders
  ahead of upstream's `aiGatewaySnippets`; #41's nav case rides under upstream's Uptime/SLOs/On-call suite; #38 keeps
  the pass reservation and takes upstream's `progressJson` reset; #33 keeps `clusterName` beside upstream's
  per-database `Result`.
- Snapshot: upstream's `agent_feedback_done` pointed at upstream's id of `security_audit_reserved_funds` (the merge
  snapshot the fork recomputed in run 31). Relinked onto the fork's leaf `9022acab90`, then
  `status_page_auto_incident_template` onto it, each with the 16 fork entities appended — `a69c54ddcb` and
  `875b66b49c3f` (the leaf; 2 893 entities); the formula proven on three untouched snapshots first. Parity green (gate).
- Route table 759 → 763 (the four new `internal` routes: agent feedback ×2, users events/sessions). The hosted
  `selfhost-regen.yml` (push-triggered run 52634817886) committed `34623d38cb`; the workflow now also
  regenerates the MCP tool descriptors, which came out byte-identical to the textual merge (the merge's
  `tool-descriptors.generated.ts` stands). No allowlisted id lost.
- Survival sweep (`fork-survival-sweep.sh 18437f6a99 a45573ff78`): 47 overlap files; 8 MISSING lines, all in the
  three hand-resolved files — the #11 comment and `impact:` expression (now the template-aware cap), the old
  `snippets.test.ts` imports and `describe` wrapper (rebuilt in upstream's style), the "Fork-only cases follow"
  comment in `status-page.test.ts` — and nothing MISSING in an auto-merged file, no MISSING-FILE. All 47 overlap
  files carry a fork residual against upstream.
- Gate: 52635059969 red at the web typecheck (the fork-only `session.selfhost.test.ts` builds a `RootModel` literal
  and upstream added `heldUrl`; fix `e0311a0b7f`); 52635815221 red at the web suite on upstream's new AI Gateway case —
  the first `snippets.test.ts` resolution carried a masked token from a redacted read (`***` for the test key), so its
  expectation could never match; rebuilt from upstream's blob in place (`97bb618d0d`); 52661078939 green at that head
  (28 of 28 steps). Typechecks ×31. Suites: query-engine infra 43; views node 2; query-engine-integrations 89;
  backend-core org + warehouse 335 passed / 1 skipped; backend-lifecycle 41; backend-integrations 45; backend-cost
  210; domain status-page 29; status-page 31; backend-alerting uptime + fence + status pages + monitors 74 (the new
  cap case included); backend-errors 12; apps/ai fork cases 43 (now with `tool-descriptors.test.ts`); apps/security-audit
  48; backend-security 54; scraper 7; selfhost `bun test` 114 pass / 0 fail, status bundle 2 pass; web 1764 (492
  files); alerting 12, pollers 9, ai-platform 53; db parity 5.
- `bun.lock`: not in the range; the green run's artifact byte-identical to the committed lock (sha256 `323d0ee4…`) —
  no lock commit.
- Deploy notes (both targets on `cc258ec0`, runs 29 + 30 + PRs #54–#57; nothing deployed): PostgreSQL 287 → 290 —
  `security_audit_reserved_funds` (run 31), `agent_feedback_done` (`agent_feedback.done_at` timestamptz nullable,
  `.done_by` text nullable), `status_page_auto_incident_template` (two new tables `status_page_auto_incident_openings`
  and `status_page_component_daily` with their FKs and org indexes; `status_pages.auto_incident_template` jsonb NOT NULL
  with the default template; `status_page_components.monitor_since_day` text nullable; one backfill INSERT of a claim
  row per already-automatic incident, `ON CONFLICT DO NOTHING`). Additive; 0 destructive statements; no
  `GRANT` / `SET ROLE`. ClickHouse 88 → 90 as in run 31 (0089 `logs.DeploymentEnv`, 0090 `gcp_metrics_hourly`); neither
  recreates a raw or rollup table, so `ch-retention` does not rerun. What changes at the images: automatic status-page
  incidents take each page's own title, message, impact and delay (the editor exposes them), open once the delay has
  passed, and a deleted one does not come back while its alert is open; the Cloudflare AI Gateway source shows a URL and
  a header instead of env and collector snippets; one unreadable PlanetScale database no longer fails the inventory
  refresh; Uptime, SLOs and On-call get their own nav rows; agent feedback can be marked done; the app-swap confirm
  holds the URL it was asked for. No new env. Images for this head are not built (`selfhost-images.yml` last ran at
  `cc258ec0`), and the fork-side delta since that pin (runs 31 and 32 with their fixes) has had no independent review
  yet. No unanswered hold: CT130's ceilings stand as recorded for run 28.
- Leftovers named, not deleted: `selfhost-up-20261203` on origin, and the `wt/sync29` worktree on
  `selfhost-up-20261223` (runs 21 and 29, both complete).

## Deploy — 2026-12-30 — web only, PR #58 (the sidebar names the signed-in member) on CT130 and Noovoleum — COMPLETE

- Image `maple-web:9a6359ca-{homelab,noovoleum}` from branch `release/cc258ec0-user-identity`: the live commit `cc258ec0`
  plus #58's three commits. Runs 31 and 32 (PG 287 → 290, CH 88 → 90) are NOT deployed and still await a review. Every
  other service stays on `cc258ec0`; no migration ran. #58 is on `selfhost` as `990392c767`, so the next full bump
  carries it and supersedes the side branch.
- Gate: `selfhost gates` 52720498297 green at `b55f84fedf`; web suite 1767, typecheck, lint and format of the changed files
  in a throwaway run; independent review HOLD, HOLD, then SHIP (Gemini Neon). The holds were right: a tab whose token is
  gone (Log out, then "Stay" on an unsaved-changes prompt) still read as root.
- CT130 09:35Z: only `maple-web-1` changed (index `a51b7221…`), restarts 0, health 200, Setup Health 39/7 before and after.
  Rollback: `compose.override.pre-web.yaml` in `/opt/maple/backups/web-identity-9a6359ca-20261230T093515Z`, recreate `web`.
- Noovoleum: infra-deploy-docker #266 (squash `0024eabd5f`, index `f4f46b53…`), deploy run 52722815314 green. Read on the live
  site through a real SSO sign-in: the menu shows the member's name, role and email. Container state was not read (Executor
  disconnected). Rollback: revert #266.
- Open: #5's hook that sent a tab to /sign-in on a 401 after a revoke is gone since the Effect UI migration
  (`platform/api-clients.ts`); the server still refuses the requests.
