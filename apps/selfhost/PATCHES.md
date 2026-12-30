# Upstream files modified by the NevrLabs selfhost fork

Keep this list minimal; every entry is a merge conflict risk.

## Upstream merge reconciliation — run 32 (2026-12-30): configurable status-page incidents, Uptime/SLOs/On-call nav, the PlanetScale inventory per database

Merge onto upstream `ac738508a9` (upstream side `18437f6a99`). Per-patch outcomes:

- #11: upstream #3831 gives each page an `auto_incident_template` (title, message, impact, delay; claim rows in
  `status_page_auto_incident_openings`; a repair sweep keyed on the delay) and replaced the hard-coded `impact: "major"`
  with the template's. The fork's rule is re-expressed on it: an informational component never opens more than a minor
  incident, whatever impact the page's template names, and a template of `none` stays none (`auto-incidents.ts`).
  `auto-incidents.test.ts` pins the cap with a `critical` page (→ `minor`) and a `none` page beside upstream's template
  cases; the `AlertsService.uptime` minor-vs-major case rides unchanged. `packages/domain/src/status-page.test.ts`
  keeps the fork's tier cases ahead of upstream's new `renderAutoIncident` suite.
- #3 / #18 / #25 / #26: upstream #3816 re-added `apps/web/src/pages/sources/model/kit/snippets.test.ts` (after #3553
  pruned it) with a Cloudflare AI Gateway case; the file is upstream's with the fork's sender case appended (`proxmox`,
  `mongodb_atlas`, `postgresql`, `twilio`). `snippets.ts` keeps the fork's four `case` arms ahead of upstream's
  `cloudflare_ai_gateway` → `aiGatewaySnippets` and its `sdkOf` simplification.
- #41: `nav.test.ts` takes upstream's multi-line `./nav` import (`isNavItemActive`, `isOnCallOpenAt`) beside the fork's
  `shellNavGroups` import; the self-hosted nav case rides under upstream's new "where Uptime, SLOs and On-call sit"
  suite. `state.ts` takes upstream's `showsOnCall` and the `hasOnCall` arm of `shellNavGroups`; `canReadSmartAlerts`
  stays Clerk-only.
- #38: `restartInvestigation` keeps the pass reservation (`reservedPass`, `.returning("autonomousTurns")`) and takes
  upstream's `progressJson: null` reset on restart.
- #33: the PlanetScale inventory keeps `clusterName` on each branch beside upstream's per-database `Result`
  (`Result.succeed(branchInfos)`; one unreadable database no longer ends the refresh).
- #5: `session.selfhost.test.ts` carries upstream's new `heldUrl` field on the root model (a gate-caught fix).
- Snapshots: upstream's `agent_feedback_done` pointed at upstream's id of `security_audit_reserved_funds` (the merge
  snapshot the fork recomputed in run 31); relinked onto the fork's leaf `9022acab90`, then
  `status_page_auto_incident_template` onto it, each with the 16 fork entities appended — `a69c54ddcb` and
  `875b66b49c3f` (the leaf; 2 893 entities).
- `gates.yml`: the apps/ai step runs `tool-descriptors.test.ts`; `selfhost-regen.yml` also regenerates the MCP tool
  descriptors (the MacBook route's step, now on Actions too).

## Upstream merge reconciliation — run 31 (2026-12-27): upstream #3784 removed anomaly detection, #3683 rebuilt the audit admission on funding plans, #3720 gave CI jobs their own queue

Merge onto upstream `18437f6a99` (upstream side `6c89019d8c`). Per-patch outcomes:

- #6: upstream #3720 moved finished CI runs and jobs (`workflow-run`, `workflow-job`) onto their own `VcsCiQueue`
  (`VcsCiQueueProducer`, a `yield*` port of `VcsSyncQueue`). The selfhost ports provide it from the same
  Postgres-backed producer, so CI jobs ride the durable consumer as the other two lanes do (`ports.test.ts` pins all
  three to one producer); the consumer's `processBatch` is unchanged.
- #37 (security audit): upstream #3683 rebuilt `reserveOrgInvocation` around funding plans (`creditsLeftUsd`, `role`,
  `expectedUsd`, `keep`; `held` replaces `spend_limit_reached`; an advisory lock serialises admissions). The
  waived-fee re-charge is re-expressed inside it: upstream's room computation is `admissionRoom`, taken under the
  lock; a reservation whose fee was waived and is asked for again under a fee is charged within `room.available`
  (`held` otherwise), priced as a Maple grant would have been (`estimatedUsd` plus the fee; the run's `reservedUsd`
  less the fee, or the plan's price). The route skips `credits.available` for an org with a provider row
  (`creditsLeft = Option.none()`), so `refuseUnaffordable` measures the org's own limit only. In `workflow.run.ts`
  upstream's `held` rides the fork's `denial`, `admit(invocation, ownAccount)` carries upstream's `role`/`keep`,
  and `settleDeadRun` takes upstream's `isPlatformRestart` and `interrupted` outcome.
- #38: upstream #3784 removed anomaly detection with its triage projection. `settleAnomalyTriage`,
  `restoreAnomalyTriage`, `PriorTriage` and the fork's six badge cases went with it; the pass fence stays
  (`reservedPass` names the pass a restart reserves, `investigationPass` on every write, the refused-report cases,
  the busy-restart refund). `InvestigationAlertHooksLive.test.ts` and `apps/web/src/pages/anomalies/fixtures.ts`
  were deleted upstream and are gone here too.
- #35 / #40: upstream moved `first_data` to `*/5`, split `security_overdue` onto the hourly lane and added
  `warehouse_quarantine` (`*/15`); the `anomaly` lane is gone. The bridge's schedules spread upstream's tables, so
  the lanes arrive without a port and `cluster-bridge.test.ts` checks every (cron, lane) against them.
- #14: `ReadServicesLiveness` rides `list.scene.test.ts`'s `entered` beside upstream's pending list (the
  `anomalies` read is gone); `list-fixtures.ts` drops `V2AnomalyServiceCount` with the page.
- #4 / #5: `auth-api.ts` imports upstream's `withSessionStorage` from `./session-storage`; the fork's
  `readSessionTokenSync` and `adoptOidcSessionFromUrl` stay.
- #37 (model provider, chat): `turn-runner.ts` resolves its models through upstream's `resolveTurnModels` on the
  fork's provider-aware `settings`; the named row's `layerLlm(settings, …)` client and `ownAccount` stay.
- #33: `PrReviewConversationService.test.ts` keeps `env-ports-worker`.
- Snapshots: upstream's `security_audit_reserved_funds` (three columns on the audit tables) pointed at upstream's
  id of the merge snapshot the fork recomputed; relinked onto the fork's leaf `194a2ac041` with the 16 fork
  entities appended, id `9022acab90` (the leaf).
- `gates.yml`: a backend-security step runs `src/services/security-audit` (the re-charge cases sat under no suite).

## Upstream merge reconciliation — run 29 (2026-12-23): upstream #3574 split `packages/backend` into thirteen layered packages, #3600 split the large factories

Merge onto upstream `09cf004f09` (upstream side `9c9deafc32`). Per-patch outcomes:

- Paths: every `packages/backend/src/<area>/…` the entries below name now reads as its split package:
  `services/{warehouse,org}` and `queries/` → `backend-core`; `services/{alerts,status-pages,uptime}` →
  `backend-alerting`; `services/cost` → `backend-cost`; `services/integrations` → `backend-integrations`;
  `services/errors` → `backend-errors`; `services/security-audit` → `backend-security`; `services/vcs` →
  `backend-vcs`; `services/org/setup-audit*` → `backend-lifecycle/src/services/lifecycle/setup-audit/` (one module
  per check family); `platform/*` → `backend-platform`, the fork's `env-ports-worker` and `chat-sessions-worker` twins
  with it. Every `@maple/backend/…` specifier in the fork's files was re-pointed the way upstream re-pointed its own.
- #37 (model provider): `backend-core` may import only the layers below it (#3614's `scripts/workspace-layers.test.ts`
  also checks manifests and cycles), so the generic signer (`makeOidcSigner`, `OidcSigner`, `oidcDiscovery`,
  `MODEL_TOKEN_SECONDS`, `AwsOidcKeyError`) moved to `packages/backend-platform/src/platform/oidc-signer.ts`;
  `backend-integrations/.../aws/oidc.ts` keeps `makeAwsOidcSigner` and re-exports the rest under the same names, and
  `aws/errors.ts` re-exports the error (same tag). The test RSA keys (`MAPLE_TEST_OIDC_KEY`, `OTHER_TEST_OIDC_KEY`)
  moved to `packages/backend-testing/src/testing/oidc-test-key.ts` for the same reason; `aws/fake-aws` re-exports them.
- #16 (setup audit): re-applied inside the split engine with the same semantics — `types.ts` (`nativeSpanShape`),
  `helpers.ts` (`nativeSpanProfiles`, `hasNativeSpans`, `nativeAuditPass`), `classifiers.ts` (LOG-02's traced set),
  `checks-telemetry.ts` (LOG-01, STAT-02, STAT-04), `checks-traces.ts` (TRC-01's fixHint). The
  `setup-audit.clickhouse.e2e.test.ts` suite sits in `backend-core/src/services/warehouse` beside the native-shape query.
- #37 (security audit): upstream split the store; the failed-attempt sandbox fee (`:fail:` agent ids, the fee charged on
  grant, `sandboxUsd`) lives in `backend-security/.../security-audit-spend.ts`, its doc line in `security-audit-views.ts`.
- #24 / #37 wiring: `apps/api/src/runtime/service-graph.ts` is upstream's composition root again; the fork's services
  ride `backend-core/src/layers.ts` (`CoreServicesLive`) and `apps/ai/src/runtime/mcp-service-graph.ts` as before. 154
  import statements that upstream's version of a file no longer has and the body never used were dropped (149 in
  `service-graph.ts`). Where upstream's `env-ports`/`chat-sessions` and the fork's `-worker` twins met in one file, the
  fork's Worker-only module wins and the name leaves upstream's statement.
- #14: the toolbar is upstream's `ListToolbar`; `DeadToggle` and the `N dead hidden` tally ride its `trailing`.
- #38: `InvestigationService.ts` keeps `restoreAnomalyTriage` (fenced to `pending`); the settle path writes through
  upstream's `alertHooks.setAnomalyTriageStatus` (the hooks are a required dependency now, and `backend-errors` sits
  below alerting). The fork's badge-reading cases provide `settlingHooks`, a test layer that performs the Live
  layer's `AnomalyIncidents` write, where upstream's cases take `InvestigationAlertHooks.noop`.
- #32 / #31: the pod-inventory and liveness handlers upstream extracted from `query-engine.http.ts` live in
  `apps/api/src/routes/internal/query-engine-k8s-infra.ts`, the hourly rollup fallback (`withInfraMetricsHourlyFallback`,
  `podFacets`, `podFacetsRaw`) with them.
- #29: `apps/ai/src/mcp/transport/stateless-http.ts` is upstream's again — the fork's three lines were earlier forms of
  what #3542 ships (`isDiscoverMessage`, `nonInterruptCause`).
- #40: upstream added an `ai_outbox_wake` minute lane that dispatches through `AlertingClusterWake` (unbound here, so a
  no-op). It lists the triggers #40's minute `cluster_reconcile` seed already runs (`listOverdueAiAlertingTriggers`:
  flow runs, escalations, smart alerts, verifications, custom domains), so nothing was ported.
- Snapshots: upstream's four new migrations branch off the backfill (`error_notification_policy_scoping`,
  `probe_revisions`) and merge again (`merge_probe_and_error_policy_migrations`). Both roots were relinked onto the
  fork's recomputed backfill id `58c7b33fe9`, the 16 fork entities written into all four, ids recomputed in order
  (`900502cc95`, `dcae24eb82`, `a3a601f7de`; leaf `194a2ac041`).
- `gates.yml` typechecks the thirteen packages where it typechecked the monolith and runs the backend suites from
  their new homes; new steps cover the pass fence, the chat runtime's fork cases and the audit's grants (all three met
  upstream in this merge's conflicts). `.github/workflows/selfhost-regen.yml` (new; a push that touches the file runs it,
  the images-workflow trick, since the fork's default branch is the upstream mirror) regenerates the route table and
  the kit index on a branch and commits them back.

## Upstream merge reconciliation — run 28 (2026-12-20): upstream #3542 moved per-target work onto Effect Cluster, #3553 pruned the suites

Merge onto upstream `9c9deafc32` (fork base `89480bf567`). Per-patch outcomes:

- The cluster move (#3542): the four wake ports are `serviceOption`, so nothing was ported to `ports.ts`, and `ApiClusterWake`
  falls back to #6's queue. The jobs it took off cron ride #40.
- #29's Worker-only imports (`env-ports-worker`, `chat-sessions-worker`) sit beside upstream's new `cluster-wake` imports in
  both `scheduled.ts`, `alerting/worker.ts`, `org-eraser/worker.ts` and `api/worker/bindings.ts`. `env-ports.ts` and
  `chat-sessions.ts` are unchanged upstream.
- #13: upstream's `toCamelKeys(rest)` (`apps/api/src/routes/v2/wire-keys.ts`) carries `tier` through create and update, so the
  fork's two hand-written lines there are gone. The response line stays.
- #33: the PlanetScale page's reload and time-range messages and handlers are upstream's shared `FrameMessageFields` /
  `frameHandlers` (`apps/web/src/kit/time-frame.ts`). The fork's `GotLinkedCursor` message and handler (a drag across the
  usage charts zooms the URL) stay beside them.
- #38: `settleAnomalyTriage` keeps its `FOR UPDATE` fence (only rows still in the settled status move), rewritten onto
  upstream's shape: `first` / `rest`, and the update in `alerts/anomaly/triage-status.ts` (which carries the
  "never overwrite a settled triage" guard).
- Tests. Upstream #3553 pruned 690 suites. Rule: upstream's file, plus only what the fork added for its own behaviour.
  - The five suites it deleted are fork-only files headed with their patch number: `packages/views/src/lib/infra-chart-units.test.ts`
    (#28), `apps/web/src/pages/sources/model/kit/snippets.test.ts` (#3, #18, #25, #26),
    `apps/web/src/pages/status-pages/model/shared/derive.test.ts` (#11),
    `packages/backend/src/services/integrations/planetscale/api-metrics.test.ts` (#33, #35) and `apps/ai/src/chat/investigation.test.ts` (#38).
  - In 23 other suites (the AI settings story included) a fork test goes back inside the describe it was written
    in, with that describe's own declarations and hooks (30 in place); where upstream no longer has the describe it
    stands after the marker line `// Fork-only cases follow; …` (27). A fork test is one whose opening line is among
    the fork's added lines and that is not upstream's test under another title. A fork edit inside an upstream test
    does not survive the upstream rewrite: it is re-applied inside upstream's new test when the fork's source
    requires it, from the table `~/.local/share/terminus/maple-sync/sync28-inside-edits.json` (24 edits: #22's
    credits request and `costSize` rows, the pods summary's `Resource`, `investigationPass`, the OIDC token's
    `jti`, a failed filing answering "none"), never by restoring the dropped test. Chat sessions seed the
    investigation the fork's router requires (`seedInvestigation`) in each of upstream's scenarios that expects
    a session.
- The SQL baseline is retired with upstream (`__sql_baseline__/`, `catalog.baseline.test.ts`, `update-sql-baseline.yml`).
- Snapshot chain: upstream's two new snapshots (`error_notification_env_routing`, additive; `backfill_json_null_alert_tiers`,
  an UPDATE) carry the 16 fork-only entities and hang off the fork's `smart_alerts_evidence` snapshot: `62226b8ddc` →
  `809e30c76d` → `58c7b33fe9` (twice: the second migration changes data only, as upstream).
- Gate: the typecheck loop also covers `apps/org-eraser` and `apps/security-audit`, where this merge's conflicts landed.
- Survival sweep: 199 overlap files, 21 with a missing fork line — the two source files above (superseded, rewritten) and
  the dropped test edits.

## Upstream merge reconciliation — run 26 (2026-12-19): MCP Apps, Smart Alerts, the infra chart rework, a test-inclusive backend typecheck

Merge onto upstream `89480bf567` (fork base `9e9e90057e`). Per-patch outcomes:

- Snapshot chain: upstream's four new snapshots carry the 16 fork-only entities (run 25's fifteen plus
  `org_model_providers.federation`) and hang off the fork's `model_provider_federation` snapshot, which keeps its own
  (the kit wants a snapshot on every migration sorting after the first one that has one). The chain reads
  `f20fadc0a6` → `4f0acf4e60` → `8aebc3ff49` → `a07ed88198` → `62226b8ddc` → `809e30c76d`; `db:check` and the parity
  suite cover it.
- #33: `MetricChartCards` is upstream's again — #3503 ships an interactive multi-series legend where the fork drew a
  static one; the PlanetScale page passes the `onLinkedCursor` that change made required (a drag across the usage
  charts writes the URL's window, as on the AWS and Railway pages).
- #27, #24, #37 (test doubles): upstream's `packages/backend` typecheck now includes `src/**/*.test.ts`. The
  claim-fence suite reads `AlertServices` and builds its warehouse double through `makeWarehouseServiceStub`; the
  Atlas presence read answers the wire row through `answeringCompiledQuery`; the model-provider `ride` helper
  constrains `E` to `ModelCredentialError`.
- #29: upstream's MCP App (`ui://maple/investigate-v1.html`, #3518) rides the in-process `/mcp` with no port — the
  resource is registered in the server #29 builds, and `apps/ai`'s new runtime import of `@maple/cache` resolves in
  the selfhost bundle (the gates' bundles step).
- The fork lines this merge touched follow #3444's `Num.*` arithmetic where upstream did. The lint lane was not
  re-measured after #3544's oxlint bump (outside the gate).

## Upstream merge reconciliation — run 25 (2026-12-16): upstream pruned its snapshots, retired the uptime rule backfill and adopted failure-counted uptime

Merge onto upstream `9e9e90057e` (fork base `ccbd4a4513`). Path rules and per-patch outcomes:

- Snapshot chain: upstream (#3473) keeps only its two newest snapshots, so every fork-only entity — the
  `tier` column and `org_model_providers` with its columns — is written into both
  `20261213133532_require_alert_tiers_and_history` and `20261213203129_alert_delivery_sends` (ids recomputed as
  the kit does, the newer pointing at the older), and the fork's own `org_model_providers` snapshot is gone
  with its pruned parent. The run-24 chain below is history: `db:check` and the parity suite cover the
  two-snapshot chain.
- Fixture, state and local-ui fixture-data files: PR #17's knip pruning and upstream's #3468/#3491 removed the
  same dead exports, so those files are upstream's content now — the fork carries no delta on them. Where
  upstream's new code imports an export the pruning had removed (`localTraceDetailFixtureLayer` in local-ui's
  trace-detail fixtures, `EMPTY_SETTINGS` in `code-review/settings/states.ts`), upstream's file is back.
- #11: upstream #3437 counts failed checks against uptime itself (`badChecks = max(failures, downChecks)`); the
  fork's `uptimePercent` and its expectation overrides are gone. What stays is the informational tier and
  `rowStatus` (now reading `badChecks`); the client script's window uptime is upstream's `bad(c)`.
- #13: upstream removed the uptime rule backfill, so `UptimeAlertSource.ts` is upstream's again; `tier` enters
  `uptimeRuleFields` at the two `writeUptimeRule` sites.
- #16: `auditNativeSpanProfileByServiceQuery` stays; its unused row interface went with upstream's pruning
  (#3491).
- #22–#25: upstream split the pasted-credential adapters into `CostConnectionProviders` (`CostSyncService.ts`);
  the fork's MongoDB and Twilio adapters sit there beside `morph`, and `COST_CONNECTION_PROVIDERS` names them.
- #28: upstream rebuilt the pod query on `point.*` accessors with semconv variants (`infraMetricVariants`,
  #3492/#3493); the kubelet `*_request_utilization` spellings are listed through that helper, in the cpu
  average and the metric list.
- #32: the whole-hour condition sits inside upstream's canonical metric filter (`hourlyPartials`).
- #33/#35: the cluster rows ride upstream's `Num.*` window in `PlanetScaleMetricsService.ts`;
  `PlanetScaleInfraTimeseriesOutput` was an unused interface and is gone.
- #37 (model provider): `makeOidcSigner` keeps its `seconds` parameter (`MODEL_TOKEN_SECONDS`) beside
  upstream's `Num.*` claims; `SourcesService` keeps the `Option`/`Record`/`Result` imports the fork's Atlas and
  push-platform reads use.
- #5: upstream's `canReadDeployments` sits beside `requiresSession: sessionRequired()` in both builders;
  `ServicesSearch` carries upstream's `sortBy`/`sortDir` beside the fork's `dead`; the infra-surfaces message
  carries upstream's `isComplete` beside the fork's presence flags.
- #39 (service map): upstream #3434 gave `aggregateServiceOverviews` its merge math (rates sum,
  throughput-weighted p50 and error rate, worst p95, the multi-row flag); the aggregator takes the node key
  resolver, so `buildFlowElements` folds through it under the split rule instead of keeping the first row per
  key.
- The fork lines this merge touched follow upstream's #3444 arithmetic (`Num.*`), which the lint enforces
  without a baseline now. The Proxmox page follows #3472's rendered design rules (the kit `Badge` for the
  offline chip, the `tracking-caption` token, no radius on the kit `Meter`, no colour transition).
- `gates.yml`: typechecks `apps/local-ui` and runs the views service-map suite; neither sat under a step
  before.

## Upstream merge reconciliation — run 24 (2026-12-13): upstream split `WarehouseQueryService.ts`

Merge onto upstream `ccbd4a4513` (fork base `282f7ba99a`). Upstream #3411/#3413 moved the warehouse drivers and
the route out of `packages/backend/src/services/warehouse/WarehouseQueryService.ts` into sibling files, so every
#1 path in the run-23 section and in the entry below reads through this rule: the driver, and the fork's insert
branch `insertJsonEachRow`, → `warehouse/clickhouse-client.ts`; the ingest branch of `resolveRoute`, the fork's
`selfhostWrite` route, → `warehouse/route-resolution.ts` (`makeResolveRoute({ …, selfhostWrite })`); the
`CLICKHOUSE_WRITE_USER`/`_PASSWORD` read stays in `WarehouseQueryService.make` and is passed in from there. The
fork's two driver tests moved with upstream's into `clickhouse-client.test.ts`, and the route has one test of its
own in `route-resolution.test.ts`.

- #1: as above. A plain `bun install` on the merged lock is byte-identical again: the catalog line is upstream's
  4.2.1 for `@effect/ai-anthropic` too, and the package entry is written from the resolver, never by hand.
- #13: upstream moved the backing rule's claim and write into `writeUptimeRule` (`uptime-rule.ts`, built on
  `makeManagedRuleWriter`); `tier` enters `uptimeRuleFields` at both call sites and in the backfill as before.
  Upstream's two new migrations arrived with snapshots that pointed at upstream's id of the snapshot the fork had
  recomputed, so the folder held two leaves. The chain now runs in migration order — `org_clickhouse_access_credentials`
  → `alert_flow_workflow_journal` → `vcs_webhook_deliveries` → `org_model_providers` — with `tier` in all four and
  the head carrying both sides' tables (ids recomputed as the kit does; `db:check` and the parity suite cover it).
- #5: upstream's `profilesAccess` sits beside `requiresSession: sessionRequired()` in `context.ts` and both
  builders in `root/session.ts`; the viewer rule itself is unchanged.
- #35: upstream extracted the schedulers' tick helpers into `makeScheduledTicks` (`platform/scheduled-tick.ts`);
  both `scheduled.ts` files keep the fork's `env-ports-worker` import beside it.
- The per-org model provider (fork PRs #12/#13, no entry here): its `Llm.ts` branches sit beside upstream's
  review-model fallback (#3419), and the root catalog pins `@effect/ai-anthropic` at upstream's effect 4.2.1.
- `gates.yml`: typechecks `packages/ai-platform`, `apps/alerting` and `apps/pollers`, and runs the two schedulers'
  suites and the model-provider suite; none of the three was covered before.

## Upstream merge reconciliation — run 23 (2026-12-09): upstream flattened `src/native`

Merge onto upstream `282f7ba99a` (fork base `9ce8182c72`). Upstream #3330 flattened `apps/web/src/native/**`
into the app root, so every `native/…` path in the run-21 table and in the entries below reads through this rule:
`native/pages/<x>` → `pages/<x>`, `native/kit` → `kit`, `native/queries` → `queries`, `native/root` → `root`,
`native/model/<page>/…` → `pages/<page>/model/…`, `native/model/kit` → `kit`, `native/shell` → `shell`, and the root
files (`context.ts`, `island.ts`, …) → `apps/web/src/`; `@maple/views/ui/*` → `@maple/views/kit/*`. The fork's
push-platform data and models sit beside upstream's providers at
`apps/web/src/pages/infra-integrations/model/{proxmox,atlas,postgres}/` (git's directory-rename detection had parked
them under `shell/infra-integrations/`), their pages at `pages/infra-integrations/<x>-list/`.

- #1: upstream rebuilt `createClickHouseSqlClient` (secret redaction, `runWithReadOnly`, `cancelOnClientClose`). The
  insert branch is re-expressed inside that shape, and the fork's `insertJsonEachRow` takes upstream's `redact`, so
  the write credential is redacted out of driver errors the way the read credential now is.
- #5: upstream's new `signedInPageContext` (`root/session.ts`) is the builder shell routes and the provider connect
  drawer use; it reads `sessionRequired()` like the bare-route one (it was built on `isClerkAuthEnabled` alone, which
  would have handed a viewer every permission again). `root/session.selfhost.test.ts` pins it.
- #12: the fork's import merged beside upstream's in `errors.ts`; the three `ServiceName.neq(UPTIME_SERVICE_NAME)`
  filters are untouched.
- #13: upstream pruned every migration snapshot but the newest two, so the fork's `tier` column is written into both
  that remain (`20261207120000_ingest_gateway_column_updates`, `20261208170518_org_clickhouse_access_credentials`;
  ids recomputed as the kit does, the newer pointing at the older) and the fork's own
  `20261103172002_uptime_monitor_tier/snapshot.json` is gone (its parent no longer exists). `db:check` and the
  parity suite cover it.
- #18: the Atlas organization alias is `atlasOrg`. Upstream's raw-SQL validator (#3320) refuses an alias spelled
  like `OrgId`, since one could shadow `$__orgFilter`.
- #27: upstream split `AlertsService.ts` into twelve modules (#3326). The millisecond fence lives in
  `packages/backend/src/services/alerts/alert-rule-claims.ts` (`upsertStatesUnderClaim`), re-applied there.
- #3/#14: upstream #3328 moved `formatWarehouseDateTime` to `@maple/query-client` and dropped `@maple/query-engine` from the
  web app's dependencies; the Proxmox reader (`model/proxmox/data.ts`) and `pages/services/liveness.ts` import it from there.
- Retired with upstream: the 96 `__parity__/*.html` snapshots the fork had redrawn (status pages, cost add-source,
  the source picker, the shell nav). `otel/builder-config.yaml` stays: upstream deleted its collector recipe
  (#3325) and the selfhost image build still reads it (#7, #10).
- `gates.yml`: the web step runs the whole `apps/web` suite (a directory list would name places the patches no
  longer live); it adds the `packages/db` parity suite and typechecks `packages/db`, `packages/primitives`,
  `apps/api`, `apps/status` and `apps/ai`; the alchemy workspace is built before the typechecks.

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
| #28 absolute figures | `page/infra/**` | `native/pages/infra/**` + `native/kit/InfraRowParts.ts` (upstream PR #3239's port) — **absorbed upstream as #3280 in run 22**; entry below shrunk |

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

## 1. `packages/backend-core/src/services/warehouse/WarehouseQueryService.ts` — internal writes to ClickHouse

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

**Where (since run 24):** `warehouse/clickhouse-client.ts` (the insert branch), `warehouse/route-resolution.ts`
(the ingest route), `WarehouseQueryService.ts` (the write-credential read) — see the run-24 reconciliation above.

**Verify after rebase:** `bun run --cwd packages/backend-core typecheck`; `bun run --cwd packages/backend-core test
src/services/warehouse` (the route test and the two driver tests are the fork's); alert rule
`/v2/alerts/rules/:id/checks` returns 200 with rows; `SELECT count() FROM maple.alert_checks` grows each minute.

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
tab session -> /sign-in), `root/shell/state.ts` + `root/shell-view.ts` + `shell/ShellMenus.ts` (chip/menu show the OIDC name + role; the
Effect UI migration in run 21 dropped this and every member read as "Root" until `root/shell.scene.test.ts` pinned it),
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
- `ports.ts` — `selfhostPorts(env, vcsSync?)`: the queue producer is injected for all three upstream VCS lanes
  (`vcs-sync`, `vcs-backfill`, and `vcs-ci` since upstream #3720 gave finished CI runs and jobs their own queue);
  the dropping stub remains only as the fallback when no PG URL is set.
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
  `degraded`); `overallStatus` (banner) ignores informational components; `rowStatus` = row/group icon is at least
  degraded when today's bar has bad checks. (The `uptimePercent` fix — failed checks count against uptime — is
  upstream's since #3437, run 25: `badChecks = max(failures, downChecks)`; `rowStatus` reads it.)
- `packages/backend-alerting/src/services/status-pages/auto-incidents.ts` — reads `group_name`; an informational
  component opens at most a `minor` incident, whatever impact the page's `auto_incident_template` names (upstream #3831;
  a template of `none` stays none). `auto-incidents.test.ts` pins the cap.
- `packages/backend-alerting/src/services/status-pages/StatusPageSnapshotBuilder.ts`, `packages/status-page/src/preview.ts`,
  `apps/web/src/page/status-pages/shared/derive.ts` — pass `informational` to `deriveComponentStatus`.
- `packages/status-page/src/{page,select,script,styles}.ts` — row/group icons from `rowStatus`; hero "Affected" lists
  core only; one `Informational · does not affect the overall status` divider before the first informational group;
  the client script's window uptime is upstream's `bad(c)` (the same rule as the server since run 25).
- 2026-11-17 (run 8): upstream moved the hero call into `renderPageHero` and made the System status panel a
  `flatMap` with an `onlyId` filter; the core-only "Affected" filter now lives in `renderPageHero`, and the divider
  renders only on the full panel (not the single-component preview). Upstream's new `statusReason` (editor) treats a
  down informational monitor's `degraded` as the monitor's own status, so it gives no reason (derive.test.ts).
- Tests: `packages/domain/src/status-page.test.ts` (+ tier cases; the uptime expectations are upstream's own since run 25), `packages/status-page/src/render.test.ts` (divider/hero/icon), `packages/backend-alerting/src/services/alerts/
  AlertsService.uptime.test.ts` (minor vs major auto incident). Negative controls: each of the 5 behaviours sabotaged
  -> a test went red.

**Verify after rebase:** `vitest run` in packages/domain, packages/status-page, and
`packages/backend-alerting test src/services/alerts/AlertsService.uptime.test.ts src/services/status-pages`; `tsrs --noEmit` in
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
- `packages/backend-alerting/src/services/alerts/AlertRuleModel.ts` — `uptimeRuleFields({ tier })`.
- `packages/backend-alerting/src/services/uptime/UptimeMonitorsService.ts` — reads/writes `tier`; a tier change rewrites the
  backing rule (through upstream's `writeUptimeRule` since run 24). (The rule backfill that also carried the tier
  left with upstream's removal of the backfill, run 25.)
- Tests: `UptimeMonitorsService.test.ts` ("backs a core monitor with a critical rule and keeps an info monitor's rule
  disabled"), `AlertsService.uptime.test.ts` ("an info monitor that is down opens no incident, and demoting a core one
  resolves it"). Both red when the mapping is removed; the first also when the tier-change detection is removed.

**Config:** deploy repo `wiring/uptime-targets.yaml` `tier:` → `wiring/uptime-monitors.py` sends `tier`.

**Verify after rebase:** in packages/backend-alerting `vitest run src/services/uptime/UptimeMonitorsService.test.ts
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
**Measured:** logs leg 158M rows / 47-55 s -> 13.8M rows / ~0.25 s on prod; async insert 5087 ms -> 187 ms.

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
**Change:** `packages/backend-cost/src/services/cost/providers/aws/`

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

**Verify after rebase:** the `src/services/cost/providers/aws` tests in `packages/backend-cost`; on a credited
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
- `packages/backend-cost/src/services/cost/providers/mongodb/` (new) — `mongodb-costs-api.ts` (service-account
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
  **Verify after rebase:** `bun run --cwd packages/backend-cost test src/services/cost`, `bun run --cwd apps/web test src/page/cost`,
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
  **Verify after rebase:** `bun run --cwd packages/backend-core test src/services/org/SourcesService`; on the company
  Maple, Sources → MongoDB Atlas shows Receiving with a fresh time while the collector keeps sending under the
  default key.

## #25 — Twilio as a Cloud cost provider (credential paste, usage records)

**Why:** the owner wants Twilio spend (SMS, voice, numbers) on the Cloud cost page. Built as the #23 shape:
the provider union gains `"twilio"` and every exhaustive map gains one entry.
**Change (upstream files touched = the provider lists):**

- `packages/domain/src/cost.ts` — `"twilio"` in `CostProvider`; `http/twilio-cost.ts` (new) —
  `TwilioCostApiGroup` (`PUT/DELETE /internal/cost/twilio`), registered in `http/internal-api.ts`, exported from
  `http/index.ts`.
- `packages/backend-cost/src/services/cost/providers/twilio/` (new) — `twilio-costs-api.ts` (classic REST API with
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
  **Verify after rebase:** `bun run --cwd packages/backend-cost test src/services/cost`, `bun run --cwd apps/web test src/page/cost`;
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

**Change:** `packages/backend-alerting/src/services/alerts/AlertsService.ts` (since run 23: `alert-rule-claims.ts`, where
upstream #3326 moved `upsertStatesUnderClaim`) — the fence's two comparisons read "same
value" as the same millisecond (`>= ms - 1 ms and < ms + 1 ms`, which holds whether the driver floors or rounds).
The edit fence itself is unchanged: an edit moves `updated_at` by whole milliseconds and still drops the write
(the scheduler suite's "edited before its flush" case). Test: `AlertsService.claim-fence.test.ts` (red on the
old comparison: a microsecond `updated_at` and a microsecond claim touch both fence the flush out).

**Verify after rebase:** `bun run --cwd packages/backend-alerting test src/services/alerts/AlertsService.claim-fence.test.ts`
(runs in the gates beside the status-page tier suite); live: a rule with a microsecond `updated_at` writes its
state on its next tick after the deploy, then on every state change or the state heartbeat (4.5 minutes), and
alerting logs no `claim lost mid-evaluation` for it.
Upstream fix candidate (`pr/` branch off upstream/main carrying only the fix and its test).

## #28 — Figures beside the percents: every infra percent — tables, cards and charts (web + query)

**Upstreamed and absorbed (run 22).** The feature merged upstream as MapleTechLabs/maple#3280
(`8595a64e48`, "#3239 + review fixes", 2026-12-05) together with #3275 (`f038356b11`, hosts, pods and
workloads read from the new `infra_metrics_hourly` rollup). On every file the feature touched the fork now
carries upstream's bytes: `packages/query-engine/src/ch/queries/{infra,containers}.ts` and their tests,
`packages/backend-core/src/queries/registry.ts`, `packages/domain/src/http/query-engine.ts`, the `apps/ai` eval
world, `native/pages/infra/**`, `native/kit/{InfraCells,InfraRowParts,InfraCharts}.ts`,
`native/pages/infra/kit/format.ts`, `views/lib/infra-chart-units.ts`, the Supabase health readers and the infra
parity snapshots. The fork's own take on the same review round (`b88b649ed4`: per-scrape memory total, the
filesystem totals under `hostInfraTimeseries` revision 2) gave way to upstream's (avg used ÷ avg share; the
totals query under its own cache id `hostInfraFilesystemTotals`), which is the version the owner reviewed and
landed.

**Why (2026-12-02, kept for the record):** the owner's ask — "A lot of infra/host metrics doesn't show actual
CPU and memory use and instead only show memory/cpu %. We want direct numbers to show too." Hosts, pods,
workloads, containers, nodes, Supabase and the detail charts now show the figure beside each percent from
metrics the collectors already send (`system.cpu.logical.count`, `system.memory.usage` bytes, the kubelet's
limit shares, docker_stats limits); a figure is shown only where the data gives one.

**Still fork-side:** only consumers of upstream's formatters — the #3/#18/#26 push pages draw node figures with
upstream's `kit/format.ts` and `InfraCells.ts` — and `gates.yml`, which keeps running the infra query,
containers and chart-unit suites (now upstream's tests). Earlier rounds' history: upstream #3239 (v1 merged
before run 21, `6794ee4f7e`/`644e1c57b5`), review rounds 1–3 as fork commits `b6c986bdd0`, `880c268fcc`,
`fbcd319f0c`, `ed39d51733`, `b88b649ed4`.

**Verify after rebase:** `git diff upstream/main -- packages/query-engine/src/ch/queries/infra.ts
packages/backend-core/src/queries/registry.ts packages/domain/src/http/query-engine.ts apps/web/src/native/pages/infra
apps/web/src/native/kit` stays empty; the gate's infra, containers and chart-unit suites stay green.

## #29 — `/mcp` served in-process: the MCP transport on the self-hosted ports

**Why:** upstream, maple-ai (a Cloudflare Worker) serves `/mcp`, and api forwards to it over the
`AI_WORKER` service binding. Self-host runs no Worker, so api's forward answered `503 maple-ai is
unavailable` for every MCP client: the deployment has never had a working MCP endpoint, and the client
facing it saw only Cloudflare Access's login redirect. The owner's ask is for MCP to run with the
self-host image rather than on Cloudflare.

**Change:** new `apps/selfhost/src/mcp.ts` builds upstream's `/mcp` graph — `McpRoutes`
(`apps/ai/src/runtime/mcp-http-graph`), `AiAuthLive` and `McpToolExecutorLoader`, over
`WorkerPlatformLive`, `DatabasePgLive` and the self-hosted ports — once per process on the first
`/mcp` request, and publishes it as the `AI_WORKER` port of api's forward path only (`api.ts` merges
it into the layer `makeFetch` runs; the route graph keeps the binding unbound, so an incident open does
not build a live classifier client). Api's own forward, its
`/.well-known/oauth-protected-resource/mcp` discovery, its CORS and its spans stay upstream's.
`apps/selfhost/src/ports.ts` adds the `McpToolsRateLimit` port at the Worker binding's budget (120
requests / 10 s, in-memory per process, stale windows swept past 10 000 keys), binds the three
connected-data-source budgets (`DataSourceProductionCallLimit`, `DataSourceDevelopmentCallLimit`,
`DataSourceSqlQueryLimit`) at upstream's sizes so `query_data_source` cannot spend past a source's
ration, gives every limiter one process-wide instance (api's graph and the MCP graph each build
`selfhostPorts`, and two instances of one budget would silently double it), and makes an empty
`MAPLE_PG_URL` mean "no database" instead of a parse failure. The transport's tenant resolution is
upstream's: an API key (`maple_ak_…`), an MCP OAuth bearer minted by this deployment's own
`/_api/oauth/*` + `/_api/register` endpoints, or a session. A `tools/call` stops at 85 s
(`McpToolCallDeadline`), under Cloudflare's 100 s origin read timeout, so an expensive query returns
the transport's own JSON-RPC answer rather than a bodyless 524.

**Routing (compose `Caddyfile`):** the OAuth issuer carries a path (`MAPLE_API_BASE_URL` is
`<origin>/_api`), so RFC 8414 §3.1 / RFC 9728 §3.1 place the well-known document *above* that path: a
client asks for `/.well-known/oauth-authorization-server/_api` and
`/.well-known/oauth-protected-resource/_api/mcp`. Those two paths are rewritten to the api's own
`/.well-known/…` routes. Following the 401's `resource_metadata` URL
(`<origin>/_api/.well-known/oauth-protected-resource/mcp`) skips only the *protected-resource*
rewrite; that document still names `authorization_servers: ["<origin>/_api"]`, so an RFC 8414 client
needs the authorization-server rewrite either way.

Chat, triage, `/internal/*` and the security-audit writes stay unavailable: they need maple-ai's
Durable Object and model bindings, and the same fetcher answers them with the existing 503. The tool
executor also stays lazy, as upstream: `initialize` and `tools/list` do not build it, the first
`tools/call` does.

**Deployment boundary:** on a host behind Cloudflare Access a non-browser MCP client is still stopped
at the edge (a `302` to the Access login, and the protected-resource metadata advertises only the
`cloudflared` CLI method — no OAuth). Reaching `/mcp` from a client needs a path-scoped Access policy
that exempts `/_api/mcp`, `/_api/mcp/*`, `/_api/.well-known/oauth-*`, `/_api/oauth/*`,
`/_api/register` **and** the two root discovery paths above (`/.well-known/oauth-authorization-server/_api`,
`/.well-known/oauth-protected-resource/_api/mcp`); Maple's own OAuth/API key still governs access. A
service token in the client's headers is the alternative. That is Cloudflare configuration, not part of
this patch.

**Known boundary (pre-existing self-host gap, not introduced here):** `apps/selfhost/src/users.ts`
`setDisabled`/`signOutEverywhere` revoke sessions only. An MCP OAuth grant issued to a disabled user
keeps working until its refresh family expires (30 days), exactly as an unchecked `maple_ak_` API key
already did. Disabling a user in Members must be paired with revoking their connections under Settings
→ MCP connections until that is wired into the users store.

**Browser clients are not supported.** The transport answers the wildcard preflight but refuses a
`POST /mcp` that carries an `Origin` (upstream behaviour: no origin allowlist is configured), so this
serves CLI and agent clients, not a web page. A browser client would need the app origin allowed at
the transport — an upstream change.

**Verify after rebase:** `bun test apps/selfhost/src` (`mcp.test.ts`: the chat and internal paths 503
without building the MCP graph, `/mcp-x` is not the transport) and the gates' image-parity step
(`bash apps/selfhost/dev/build-images.sh bundles`), which is what proves the `apps/ai` imports resolve
inside the selfhost bundle — the workspace typecheck does not cover `apps/selfhost`. Live on a scratch
Postgres (MacBook, 2026-12-07, `apps/selfhost` run from source): `POST /mcp` `initialize` with no
credential → `401` and `www-authenticate: Bearer resource_metadata="…/.well-known/oauth-protected-resource/mcp",
scope="mcp:tools"`; with a root session → `200` and the `maple-observability` initialize result;
`tools/list` → 137 tools; `tools/call list_dashboards` → `{dashboards, total}`; `OPTIONS /mcp` → `204`
with the transport's CORS headers; a bad `maple_ak_…` credential → `401` (not 500); `/api/chat/*` is
still `503 maple-ai is unavailable`.

## #30 — `/services` liveness prunes log partitions; ingest async writes stay inside 100 ms

**Why:** on the prod ClickHouse 26.8 host (4 vCPU), the `/services` liveness read's bare `logs` leg scanned
158M rows in 47–55 s because `maple.logs` is partitioned by `toDate(TimestampTime)` while the query bounded
only the sub-second `Timestamp`; the browser caps raw SQL at 10 s, so every cold page load paid the cap and
failed. Separately, the selfhost `ingest` profile waited for async inserts with a 5 s busy timeout while the
Maple API writes `audit_log` / `alert_checks` rows inside requests: prod measured p50 5004 ms, falling to
110 ms with a 100 ms timeout.

**Change:** fork-only `apps/web/src/pages/services/liveness.ts` (since run 23; was `native/pages/services/`) now bounds the logs leg by both
`TimestampTime` and `Timestamp` (`TimestampTime` is the whole-second floor of `Timestamp`, so no row inside
the exact `Timestamp` window is dropped).
The `metric_catalog` fallback leg is left as it was: a series-grain regroup with the exclusion in `HAVING` was
measured on prod (same 2.5M rows, identical services) and ran slower (9.2 s against 5.5-6 s) because the
regroup hashes millions of keys; the leg's ~5 s is its remaining cost.
`apps/selfhost/compose/clickhouse/users.d/20-users.xml` sets `async_insert_busy_timeout_ms` to 100 and its
comment now names the in-request writes. `liveness.test.ts` asserts the partition-time bound.

**Upstream files touched:** none; every file in the patch is fork-only.

**Measured (prod, before this fork build ships):** logs leg 158M rows / 47-55 s -> 13.8M rows / ~0.25 s;
async insert 5087 ms -> 187 ms at a 100 ms timeout.

**Verify after rebase:** `bun run --cwd apps/web test src/pages/services` and
`bun run --cwd apps/web typecheck`; after deployment, `/services` loads without the 10 s raw-SQL cap and
in-request API p50 stays near the measured 110 ms rather than 5 s.

## #32 — pod inventory reads whole hours from the infra rollup

**Why:** the pod list, its count and summary, and the pod filter facets read `metrics_gauge` for the two
partial edge hours (the facets for the whole window). `metrics_gauge` is sorted by service and metric rather
than time, so those edge reads paid for millions of wide resource-map rows on the Noovoleum prod warehouse
although `infra_metrics_hourly` already carries every resource key the pod surface uses.

**Change:** `infraPartials` gains a `wholeHours` option, used only by the pod list and pod count/summary.
On the hourly tier it reads `infra_metrics_hourly` alone, over every hour the window touches: both ends round to
the hour (start down, end inclusive), so a historical or sub-hour window never selects an empty range and a pod
running at the window end keeps `lastSeen >= end - 300 s`. Raw edges remain the exact fallback on a cluster without migration 0078. `podFacets` has
the same hourly/raw pair and the API route now falls back to it the same way `listPods` does. Hosts, nodes,
workloads, containers and pod detail keep their existing splice.

**Ceiling:** the pod window is hour-rounded at both ends: it starts up to 59 minutes early and a historical
window may include pods whose only samples fall in its end hour (up to 59 minutes past it); restoring the raw edges is the
upgrade path if that approximation ever matters. `lastSeen` stays exact because the rollup keeps the raw
points' `max(LastSeen)` state.

**Upstream files touched:** `packages/query-engine` (`infra.ts`, `infra-partials.ts`, `rollup-splice.ts`,
`registry/queries.ts`, tests and the SQL catalog baseline) and
`apps/api/src/routes/internal/query-engine.http.ts`. Not an upstream candidate: the hour-grain ceiling is a
selfhost performance trade-off for the fork's small warehouse, not a generally preferable semantic.

**Verify after rebase:** `bun run --cwd packages/query-engine test`; `bun run --cwd packages/query-engine typecheck`;
`bun run --cwd apps/api typecheck`; the query-http graph tests. Compare the checked-in old/new compiled SQL
under the task evidence directory before measuring on production.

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

**Verify after rebase:** `bun run --cwd apps/web test src/pages/services` and
`bun run --cwd apps/web typecheck`; after deployment, `/services` keeps the same alive/stale/dead classes
while the six-leg read stays under the raw-SQL cap.

## #33 — PlanetScale absolute storage and the dashboard's workload metrics (upstream PR candidate)

**Why:** the PlanetScale database page showed storage only as a percent and a few health gauges; PlanetScale's
own dashboard shows the bytes behind the percent, queries/s, errors, latency p50/p95/p99, rows, IOPS and memory.

**Change:** ingest (`packages/backend-integrations/.../planetscale/api-metrics.ts`) also asks the metrics API for the
workload/pod series (`planetscale_api_*`, latency `_ms`); `planetscale-infra.ts` returns capacity/used/WAL bytes
and those series with per-family sample counts (a missing series is a gap, not 0); the database page gains a
"Usage and workload" rail and six charts; a decimal `storage_bytes` chart unit (100 GB reads 100 GB, as
PlanetScale bills it); `MetricChartCards` drew a legend on multi-series cards (Railway/AWS pages too) until upstream #3503 shipped an
interactive one (run 26); the database page passes the `onLinkedCursor` that change made required, so a drag across
the usage charts zooms the URL as on the AWS and Railway pages.

**Upstream files touched:** all of the above; generic, filed upstream from `pr/planetscale-absolute-metrics`.

**Verify after rebase:** `bun run --cwd packages/backend-integrations test src/services/integrations/planetscale`,
`bun run --cwd packages/query-engine-integrations test`, `bun run --cwd apps/web test src/pages/infra-integrations`;
after deployment, the first PlanetScale poll per branch succeeds (`planetscale_api_queries` rows appear) — a
rejected metric name would stall that branch's poll.

## #34 — Collector image at ocb v0.164.0

**Why:** every `selfhost-images` run since 2026-12-03 ended red: upstream #3183 moved the exporter go.mod to
collector v1.70/v0.164 while `otel/builder-config.yaml` stayed at v0.151, so contrib `pkg/ottl` v0.151 failed
to compile against pdata v1.70 (the other images still published, the collector stayed at `57032169`).

**Change:** `otel/builder-config.yaml` (fork-only; upstream deleted it in #3325) pins every component to
v0.164.0 (contrib v0.164.1: contrib v0.164.0 requires `pkg/ottl` v1.2.0, which was never published); `build-images.sh` and the images workflow install builder v0.164.0 in `golang:1.26` (ocb v0.164 resolves
module versions with git, absent from the alpine image) and drop the otel v1.45 replace pins that papered over
the earlier half of the skew.

**Verify:** the images workflow's collector jobs and `manifest collector` are green.

## #35 — The selfhost scheduler drives the pollers lanes too (upstream #3327)

**Why:** upstream #3327 moved the third-party integration pollers (planetscale, cost_sync, cloudflare_analytics,
gcp/aws security, vercel, railway, supabase, fleet, digests, secret_reseal, first_data) out of `apps/alerting`
into a new `apps/pollers` Worker with its own `POLLERS_SCHEDULE`. The fork's Bun scheduler only drove
`ALERTING_SCHEDULE`, so on 76dc3056 no poller ran (Noovoleum: PlanetScale rows stopped at deploy, 2026-12-09).

**Change:** fork-only `apps/selfhost/src/alerting.ts` runs both schedules from one process: a `WORKERS` table of
`{schedule, run}` for alerting and pollers, the same per-lane deadline/overlap guard, `/health` keyed by worker and
cron, `/fire?worker=pollers&cron=…`. `@maple/pollers` added to the selfhost deps.

**Verify:** the images workflow bundles `alerting.js`; after deploy `/health` lists `pollers */5 * * * *` lanes
`ok`, and `maple-planetscale-api` rows resume.

## 36. The self-hosted AI runtime: chat sessions over a Durable Object shim

**Why:** upstream runs `apps/ai` (chat, investigations, triage, PR review, MCP) as a Worker whose `ChatSession`
is a Durable Object; the self-host stack has no workerd, so `InvestigationStarter` answered `no_binding` and a
configured model provider was inert (`docs/selfhost-ai-runtime.md`).

**Change (fork-only, `apps/selfhost/src`):** `ai/do-shim.ts` stands in for the object (`ctx.storage.sql` over
one bun:sqlite file per session id, alarms, `waitUntil`) so `apps/ai`'s `ChatSession` runs unchanged
(alchemy's `fromDurableObjectState` accepts the shim); `ai/session-layer.ts` answers the `ChatSessions` port
in-process (one activation per id, its SQLite file opened on first use, recovery on cold activation — it
assumes one api process owns the volume); `ai/session-state.ts`, `ai/clients.ts` build the model clients from
the org's provider (#37) or Maple's account; `mcp.ts` builds the chat router (`/api/chat/*`,
`/internal/chat/*`) on its own graph beside `/mcp` (#29). Upstream files touched:
`apps/ai/src/chat/{ChatSession,turn-runner,do-runtime}.ts` (the runtime layer and the evals take the shim's
context), `apps/api/src/runtime/{http-graph,service-graph}.ts` and `apps/api/src/worker/bindings.ts` (the
`AI_WORKER` port answered in-process), `packages/backend-platform/src/platform/chat-sessions{,-worker}.ts`. PR #51
wrapped the HTTP Effect in the database scope (the Worker callback path answered `program.pipe is not a
function`) and verifies the investigation belongs to the caller's org before activation.

**Verify after rebase:** `bun test apps/selfhost/src` (`ai/*.test.ts`, `mcp.test.ts`); the gates' bundles step;
live: chat history for a well-formed session id answers 200/401 and `/mcp` `initialize` answers the Bearer
challenge (SYNC-LOG, PR #51/#52 deploy records).

## 37. Per-org model provider (OpenAI, Anthropic, custom endpoints, OIDC federation)

**Why:** Maple's Workers AI / OpenRouter account is cloud-only; a self-hosted org points Maple at its own
endpoint — OpenAI, Anthropic, or any OpenAI-/Anthropic-shaped URL — with a stored API key or a
workload-identity token minted per run (`docs/model-providers.md`, `docs/workload-identity.md`; fork PRs
#12/#13, #52).

**Change:** domain — `ModelProvider`/`ModelProtocol`/`ModelCredential`, `ModelProviderDocument`,
`ModelProviderUpdateRequest`, the `/internal/model-provider` group, `model-oidc.ts` (issuer,
`aud=maple-models`); db — `org_model_providers` (one row per org, migration
`20261210142109_org_model_providers` on the fork's snapshot chain); backend — `OrgModelProviderService`
(get / set / remove / resolveForRun; keys sealed under `modelProviderKeySlot` with its reseal target; custom
endpoints must be http(s); a federated row refuses to save without a signing key and, since #52, without an
endpoint of the org's own), `model-provider-choice.ts` (the one credential resolver), `makeOidcSigner`
generalised out of the AWS signer (AWS 300 s, model tokens 900 s); api — `/internal/model-provider`
GET/PUT/DELETE behind `llm_keys:manage`, `/oidc/models` discovery + JWKS on the existing RSA key with a second
audience; ai-platform — `LlmProvider` gains `openai`/`anthropic` (native Anthropic Messages path;
`@effect/ai-anthropic` pinned in the root catalog); ai — an investigation names why its pass failed
(`autonomous-settle.ts`, #38); web — Settings → AI (provider, protocol, endpoint, model, credential).

**Upstream files touched:** `packages/ai-platform/src/Llm.ts`,
`packages/backend-platform/src/platform/oidc-signer.ts` (the generic signer; `packages/backend-integrations/src/services/integrations/aws/oidc.ts` wraps it for AWS),
`apps/ai/src/{chat/turn-runner.ts,routes/chat-sessions.http.ts,worker/bindings.ts}`, `apps/api/src/{runtime,
worker}`, `apps/web/src/pages/settings/ai/*`, `packages/domain/package.json`, root `package.json`.

**Verify after rebase:** `bun run --cwd packages/ai-platform test`; backend `src/services/org`; web
`src/pages/settings/ai`; `bun test apps/selfhost/src/ai`; live: an investigation on a row with an endpoint of
the org's own runs; `workload_identity` without one is refused at set time and named at run time.

## 38. Investigation pass fence and failure reasons

**Why:** `apply-diagnosis.ts` guarded a report on `status` only while `autonomousTurns` increments on every
restart, so a swept pass's late report landed on its replacement; a failed pass recorded the one sentence that
hid its cause (`no_diagnosis…`) while the api log held it.

**Change (PR #51/#52):** an autonomous pass's writes are fenced on the pass it was reserved for
(`apply-diagnosis.ts`: the row and the pass it is fenced to; a late write is dropped, not applied);
`InvestigationService.ts` — a swept pass's report is refused by name, the failed start's restoration reads
`FOR UPDATE` (the anomaly badge half of this went with upstream #3784's removal of anomaly detection, run 31); `turn-runner.ts` + `autonomous-settle.ts` write the reason's tag and an investigation-facing sentence
(`org_key_rejected`, `provider_unavailable`, `time_limit`, …), `no_diagnosis` staying for a pass that filed
nothing. The upstream contribution was proposed 2026-12-14 and declined by the owner for now (SYNC-LOG,
contributions table).

**Verify after rebase:** backend `src/services/errors` (`InvestigationService.test.ts`, `apply-diagnosis`,
`autonomous-settle`); ai `src/chat`; live: a retry on a refused credential names `org_key_rejected`.

## 39. Service map: one node per (service, deploy)

**Why:** the same service name runs in prod, staging and dev (`ucoapp-be-api`); a name-keyed node merged all
three into one box with every environment's callers and databases hanging off it.

**Change:** `serviceKey(serviceName, deploymentEnv)` keys a node on the deploy when the spans carry one
(`packages/views/src/service-map/graph/service-map-utils.ts`; `serviceNameOf` reads the bare name back);
`keyResolver` spends the split only where the collision is real (a name seen in more than one deploy), so
saved 3D layouts, links and selections keyed on bare ids keep working and env-less data still collapses to
one node; edges, db edges and overviews carry `deploymentEnv`/`environment`
(`packages/query-engine/src/ch/queries/service-map.ts` groups by it; `service-map-types.ts`,
`packages/web-data/src/warehouse/service-map.ts`). Overlays (runtimes, platforms, identities) keyed by bare
name are matched through `serviceNameOf`. Since run 25 the per-key fold goes through upstream's
`aggregateServiceOverviews` (rates sum, throughput-weighted p50, worst p95), so rows that share a key are
merged, not dropped.

**Verify after rebase:** `bun run --cwd packages/views test src/service-map`; `bun run --cwd apps/web test
src/pages/service-map`; `bun run --cwd packages/query-engine test src/ch/queries/service-map.test.ts`; live:
`ucoapp-be-api@prod`, `@staging` and `@dev` are three nodes.

## #37 — The org's model provider: a named row reaches the model call, and workload identity federates through the provider's token exchange (upstream candidate)

**Why:** the dashboard let an org choose OpenAI, Anthropic or a custom OpenAI-/Anthropic-shaped endpoint with a stored
key or workload identity, but the chat turn rebuilt only the OpenRouter client, so a named row's runs went through the
deployment's clients and keys (a federated token was never sent), a workload-identity row with no endpoint minted a token
for the provider's own API on every pass (`no_diagnosis` on every investigation, Noovoleum 2026-12-14), and a failed pass
recorded no reason. **Change:** PR #51 (self-host chat history and MCP in-process, pass fence), PR #52 (failure reasons in
`autonomous-settle.ts`, the named row's per-turn `layerLlm(settings)` in `apps/ai/src/chat/turn-runner.ts`, blank
endpoint/model = the provider's own, the settings-card fixes), PR #53 (this one): `org_model_providers.federation` jsonb
(migration `20261216040436_model_provider_federation`, additive), `packages/backend-core/src/services/org/model-federation.ts`
(Anthropic `POST /v1/oauth/token` jwt-bearer with the row's rule/org/service account; OpenAI `auth.openai.com/oauth/token`
token-exchange with the identity provider and service account; refusal = `ModelFederationExchangeError`, the run fails
rather than falling back to Maple's account), `model-provider-choice.ts` exchanges after minting, `OrgModelProviderService`
validates "the provider's federation XOR an endpoint of the org's own" for `openai`/`anthropic`, `custom` keeps the
endpoint-only model, and the settings card collects the provider's IDs. Upstream has no workload-identity code at this
line's generation; the domain/service/exchange pieces are the upstream contribution, the selfhost surfaces are not.
**Rollback:** a consumer older than this entry reading a federation row mints the token and presents it to the
provider's API, which refuses it: that org's runs fail with a named reason and never reach Maple's account. Re-save
the row as an API key before rolling back if its investigations must keep working. This entry's reader refuses a row
that carries both a federation and an endpoint (what an older API leaves behind when it replaces the endpoint in place). An audit in flight across a rollback ends
`org_budget_unavailable` at the first invocation it had not yet run: this entry records each grant with the account it
was given for (`granted:own`, `granted:maple`), which the older reader does not know. Start that audit again. The
same goes for one whose attempts this entry recorded: each attempt's step records its answer with the account it ran
on (`AgentAnswered`), which the older reader would take for the answer itself, and a grant for the org's own
credential carries a second recorded step ahead of the attempt (`org-budget:<agent>:maple`, its re-admission under
Maple's), which the older reader neither reads nor needs. The security-audit image also binds
`MAPLE_AWS_OIDC_SIGNING_KEY` from this entry on, as the api, ai and pollers images do. Run 31: the waived-fee
re-charge lives inside upstream #3683's admission (`admissionRoom` in `security-audit-spend.ts`); see the
reconciliation section above.

## #40 — Cron bridge for the per-target jobs upstream #3542 moved onto Effect Cluster (selfhost scheduler)

**Why:** upstream #3542 took cost sync, the 13 integration pollers, Search Console, alert flows, escalations, fix
verification, alert deliveries, status-page custom domains and Smart Alerts off cron and onto Effect Cluster entities
(Durable Object alarms, Cloudflare only), reached through `serviceOption` wake ports. The selfhost has no Cluster, so
after the merge every one of those jobs would have gone silent on CT130 and Noovoleum with green gates: `cron.test.ts`
only asserts the declared crons fire.

**Change (run 28, 2026-12-20):** `apps/selfhost/src/cluster-bridge.ts`. Upstream's `cluster_reconcile` lane lists every
live target with its due time and hands the list to its `seedCluster` parameter; the fork's scheduler
(`src/alerting.ts`, its workers built in `src/workers.ts`) fires that lane every minute instead of hourly and passes
a fork seed that runs each due target
through the same exported entry point its entity would have called (`runCostSourceWake`, `runIntegrationWake`,
`runSearchConsoleWake`, and the alerting `run*Wake` functions). Each poller kind keeps the cron its lane rode before
#3542 (`supabase_logs` every minute, the rest `*/5`, `*/15` or hourly); alerting work was minute-clocked before too.
No upstream file is modified. Post-merge PR reviews need no bridge: upstream's `cluster_reconcile` lane advances
due post-merge rows itself (`PrReviewPostMergeService.runTick`) before it calls the seed, so on the selfhost they
run every minute instead of every five; the list handed to the seed never holds a post-merge review.

**Only the bridge lane changes crons.** Upstream's `runScheduled` takes a lane only when it belongs to the cron
it is handed, and the bridge lane is an hourly lane upstream: it is handed that cron, every other lane keeps the
one it fired on (`upstreamCron`). The first wiring handed the hourly cron to every lane of the minute schedule,
which upstream would have skipped: no alert evaluation, error grouping or status-page publishing, on both
deployments, behind green gates. The pre-deploy review caught it; `cluster-bridge.test.ts` now fires the entry point's
own workers (`./workers.ts`, built by `makeWorkers`) against fake upstream modules and checks every (cron, lane)
they hand over against upstream's own lane tables. The pollers' bridge fire takes the longest
budget of the lanes it stands in for (15 minutes; they had 110 seconds to 15 minutes); alerting's keeps upstream's
110 seconds, as every tick it absorbed had.

**Difference from upstream's model, by design:** no per-entity alarm chain and no immediate wake from the process that
created the item (the wake ports stay unbound); an item waits for the next minute's reconcile, as it waited for the
next cron tick before #3542. One bridge lane per worker: a slow poller holds up the rest of that fire, where
before each poller kind had a lane of its own.

**Verify after rebase:** `bun test apps/selfhost/src/cluster-bridge.test.ts` (due-time rule, lane cadence, both seeds
against fake modules, and `the wiring the scheduler fires`: the entry point's own workers hand every lane of
every cron a cron that lane belongs to, the bridge lane rides the minute fire only, the budgets; in the gate's
`bun test apps/selfhost/src` step). Live: `POST /fire?cron=*+*+*+*+*&worker=pollers`
then `/health` shows the lane; cost sync and Cloudflare analytics rows keep arriving.

**Retire:** delete `cluster-bridge.ts`, its test, and in `workers.ts` the two seed arguments and the bridge's
schedule entries when upstream ships a non-Cloudflare runner (none planned as of 2026-12-20).

## #41 — Maple AI Alerts is off on the selfhost; the service map follows the viewer rule (web shell)

**Why:** upstream #3586 folded Smart Alerts into Alerts as "Maple AI Alerts", scored by `apps/smart-alerts`, an
Alchemy Worker. `apps/web/src/root/shell/state.ts` treats "no Clerk auth" as "every feature on"
(`canReadSmartAlerts`: self-hosted holds every permission), so after the run-29 merge the selfhost advertised a
feature nothing runs there: a non-dismissable "Maple AI Alerts · Waiting for first report · Recording only ·
Enable alerting" strip above the inbox on every load (the whole first screen on a phone), a nav view and page that
cannot work, and — because the UI assumes Maple AI replaced them — the Rules tab hiding the `Anomaly detection`
rule that still does the work (`pages/alerts/hub/view-rules.ts`). Found in the run-30 rendered UI gate. The same
class in the service map: `ServiceMapPage.ts` keyed "every permission" off `isClerkAuthEnabled` alone, so a
self-hosted VIEWER session was offered the `service_map:edit` Customize controls (the writes were still refused at
the gate) — the one page not on PATCHES #5's `requiresSession` (the run-30 review's nit; present since before
run 29).

**Change (2026-12-23):** `apps/web/src/root/shell/state.ts`: `canReadSmartAlerts` is true only under Clerk, for a
role holding `telemetry:read`; `hasSmartAlerts` and the nav follow, so the selfhost takes upstream's own path for
an org that is not scored — it keeps the anomaly alerts and threshold rules that run for it. Web only: the
`anomaly` lane, the rules, flows, escalations and destinations are untouched. `ServiceMapPage.ts`: the grants read
runs, and `grantsOf` resolves, on `props.context.requiresSession`, as every other page does; `View.ts` passes it.

**Verify after rebase:** `apps/web/src/root/shell/nav.test.ts` (`canReadSmartAlerts`, `hasSmartAlerts`, and the
self-hosted nav offering no Maple AI Alerts view) and `apps/web/src/pages/service-map/service-map.grants.test.ts`
(a viewer holds nothing, no session holds everything), both in the gate's web suite. Rendered: the Alerts inbox
has no Maple AI strip, Alerts → Rules lists the Anomaly detection rule, the service map's Customize is locked for
a viewer and open for root.

**Retire:** when upstream gates the feature on something the selfhost can answer (a capability that is false
without the scoring worker), take its predicate and drop the first change here; the service-map half goes when
upstream moves the page onto a shared grants rule.

## #42 — Chart tooltips keep a long series name inside the card (upstream issue #3695)

**Why:** the bucket tooltip's grid had an implicit column, which grows to the longest unbroken label, so `truncate`
never applied: a long cost or service name pushed the value, badge and summary outside the 20rem card. The pie
tooltip had no truncation at all. Upstream carries the same code.

**Change:** `packages/views/src/kit/charts/BucketTooltip.ts` (`grid-cols-1` on both grids, the row's label and value
stack may shrink) and `PieChart.ts` (the slice name truncates, the swatch and category count keep their size).

**Rollback:** classes only; revert the commit. **Retire:** take upstream's version once it fixes MapleTechLabs/maple#3695.

## #43 — Failures that showed nothing: chat audit entries, silent Proxmox nodes, a malformed sign-in link, Twilio's cursor

**Why:** each of these failed without a visible error. A self-hosted chat session handed its audit entries to a
queue that does not exist, so none was stored. A Proxmox node silent for 10 minutes lost its guests (their archives
then read as deleted) and after an hour its card. `/#maple_session=%` threw while the dashboard started. The Twilio
exporter cut its cursor's RFC 2822 date to ten characters and sent that as the day filter.

**Change (upstream file):** `apps/ai/src/worker/bindings.ts` `aiSessionPorts` leaves `AuditEventsQueueProducer` out when
no audit client is bound; `AuditLogService` then writes directly, as in the self-hosted api.
**Change (fork files):** `model/proxmox/data.ts` (`LAST_SEEN_SQL`, `withLastReports`: a silent node's reads run as of its
last sample) and its page; `platform/auth-api.ts`; `apps/selfhost/src/twilio.ts`; `apps/selfhost/src/ai/clients.ts`.

**Verify after rebase:** `bun test apps/selfhost/src/ai/clients.test.ts apps/selfhost/src/twilio.test.ts`;
`vitest run src/pages/infra-integrations/proxmox-list src/platform/oidc-session-url.test.ts` in `apps/web`.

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
