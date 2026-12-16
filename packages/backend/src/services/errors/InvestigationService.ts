import type { Permission } from "@maple/domain/policy"
// BOUNDARY: This module intentionally carries opaque values; callers decode them before domain use.
import { randomUUID } from "node:crypto"
import {
	type AiTriageIncidentKind,
	AiTriageResult,
	InvestigationCreateRequest,
	InvestigationDataCorruptionError,
	InvestigationDocument,
	InvestigationAgentUnavailableError,
	InvestigationNotFoundError,
	InvestigationPersistenceError,
	InvestigationStartFailedError,
	InvestigationTransitionError,
	InvestigationSnapshotFact,
	InvestigationSubjectSnapshot,
	InvestigationsListResponse,
	InvestigationProgress,
	type InvestigationStatus,
	InvestigationSubject,
	type AnomalyTriageStatus,
	type OrgId,
	type SubmitDiagnosisRequest,
	type UserId,
} from "@maple/domain/http"
import { AnomalyIncidentId, ErrorIssueId, InvestigationId, type RoleName } from "@maple/primitives"
import { decideManualStatusChange, INVESTIGATION_TRANSITIONS } from "@maple/domain/investigation-lifecycle"
import { productEventSpanAttributes } from "@maple/domain/tinybird/product-event-attributes"

import type { MapleDb } from "@maple/db/client"
import * as PG from "@maple-dev/effect-orm/postgres"
import { AlertFlowRuns, AnomalyIncidents, Investigations, type InvestigationRow } from "@maple/db/tables"
import {
	DateTime,
	Array as Arr,
	Clock,
	Context,
	Effect,
	Exit,
	Layer,
	Option,
	Schema,
	String as Str,
} from "effect"
import { diagnosisReadyDeferred } from "@maple/backend/services/alerts/alert-flow-workflow"
import { completeDeferredForActiveRuns } from "@maple/backend/services/alerts/pg-workflow-engine"
import {
	applyDiagnosisWrites,
	applyInconclusiveWrites,
	subjectTypeOf,
} from "@maple/backend/services/errors/apply-diagnosis"
import { admitManualStart, InvestigationStarter } from "@maple/backend/services/errors/InvestigationStarter"
import {
	isInvestigationStale,
	storedProgressJson,
	sweepAbandonedInvestigations,
} from "@maple/backend/services/errors/investigation-stale"
import { Database } from "@maple/backend/platform/DatabaseLive"
import { makeDbExecute, makePersistenceErrorMapper } from "@maple/backend/platform/db-execute"
import { transitionRow } from "@maple/backend/platform/transition-row"

const decodeIdSync = Schema.decodeUnknownSync(InvestigationId)
const decodeIsoSync = Schema.decodeUnknownSync(InvestigationDocument.fields.createdAt)

export const newInvestigationId = () => decodeIdSync(randomUUID())

/**
 * A row with its jsonb columns as stored. `rowToDocument` decodes each one itself, so a malformed
 * field surfaces as `InvestigationDataCorruptionError` naming it instead of failing the read.
 */
type StoredInvestigationRow = Omit<
	InvestigationRow,
	"subjectJson" | "snapshotJson" | "reportJson" | "progressJson"
> & {
	readonly subjectJson: unknown
	readonly snapshotJson: unknown
	readonly reportJson: unknown
	readonly progressJson: unknown
}

const selectStored = ($: PG.ColumnAccessor<typeof Investigations.columns>) => ({
	...$,
	subjectJson: PG.undecoded($.subjectJson),
	snapshotJson: PG.undecoded($.snapshotJson),
	reportJson: PG.undecoded($.reportJson),
	progressJson: storedProgressJson($),
})

const decodeAnomalyIncidentId = Schema.decodeUnknownOption(AnomalyIncidentId)

const triageStatusFor = (status: InvestigationStatus): AnomalyTriageStatus =>
	status === "investigating" ? "pending" : status === "failed" ? "skipped" : "completed"

/** An anomaly's triage badge before a start re-armed it, put back when that start does not happen. */
type PriorTriage = { readonly id: AnomalyIncidentId; readonly triageStatus: AnomalyTriageStatus }

const makePersistenceError = makePersistenceErrorMapper(
	InvestigationPersistenceError,
	"Investigation persistence failure",
)

export interface ListInvestigationsOptions {
	readonly issueId?: ErrorIssueId
	readonly incidentKind?: AiTriageIncidentKind
	readonly incidentId?: string
	readonly status?: InvestigationStatus
	readonly limit?: number
	readonly offset?: number
}

/** The person or key behind a manual start or restart, with what the credential holds. */
export interface ManualStarter {
	readonly userId: UserId | null
	readonly roles: ReadonlyArray<RoleName>
	/** What they may do: a custom role's permissions are not in its role name. */
	readonly permissions: ReadonlyArray<Permission>
	/** Whether the credential's scopes reach data sources: a session's do, a scoped key's may not. */
	readonly mayReadDataSources: boolean
}

export interface InvestigationServiceApi {
	readonly listInvestigations: (
		orgId: OrgId,
		opts: ListInvestigationsOptions,
	) => Effect.Effect<
		InvestigationsListResponse,
		InvestigationPersistenceError | InvestigationDataCorruptionError
	>
	readonly getInvestigation: (
		orgId: OrgId,
		id: InvestigationId,
	) => Effect.Effect<
		InvestigationDocument,
		InvestigationPersistenceError | InvestigationNotFoundError | InvestigationDataCorruptionError
	>
	readonly createInvestigation: (
		orgId: OrgId,
		userId: UserId | null,
		request: InvestigationCreateRequest,
	) => Effect.Effect<
		InvestigationDocument,
		InvestigationPersistenceError | InvestigationDataCorruptionError
	>
	readonly createAndStartInvestigation: (
		orgId: OrgId,
		by: ManualStarter,
		request: InvestigationCreateRequest,
	) => Effect.Effect<
		InvestigationDocument,
		| InvestigationPersistenceError
		| InvestigationAgentUnavailableError
		| InvestigationStartFailedError
		| InvestigationDataCorruptionError
	>
	readonly restartInvestigation: (
		orgId: OrgId,
		id: InvestigationId,
		by: ManualStarter,
	) => Effect.Effect<
		InvestigationDocument,
		| InvestigationPersistenceError
		| InvestigationNotFoundError
		| InvestigationTransitionError
		| InvestigationAgentUnavailableError
		| InvestigationStartFailedError
		| InvestigationDataCorruptionError
	>
	readonly updateStatus: (
		orgId: OrgId,
		id: InvestigationId,
		status: InvestigationStatus,
	) => Effect.Effect<
		InvestigationDocument,
		| InvestigationPersistenceError
		| InvestigationNotFoundError
		| InvestigationTransitionError
		| InvestigationDataCorruptionError
	>
	readonly submitDiagnosis: (
		orgId: OrgId,
		id: InvestigationId,
		request: SubmitDiagnosisRequest,
		investigationPass?: number,
	) => Effect.Effect<
		InvestigationDocument,
		| InvestigationPersistenceError
		| InvestigationNotFoundError
		| InvestigationDataCorruptionError
		| InvestigationTransitionError
	>
	/**
	 * Record what the running pass is doing. The caller owns accumulation and write rate (the table
	 * replicates with REPLICA IDENTITY FULL). Only a row still `investigating` moves.
	 */
	readonly recordProgress: (
		orgId: OrgId,
		id: InvestigationId,
		progress: InvestigationProgress,
		investigationPass?: number,
	) => Effect.Effect<void, InvestigationPersistenceError>
	/**
	 * Record that the autonomous pass ended without a diagnosis. Only a row still
	 * `investigating` moves; a diagnosis that landed meanwhile is never overwritten.
	 */
	readonly failInvestigation: (
		orgId: OrgId,
		id: InvestigationId,
		error: string,
		investigationPass?: number,
	) => Effect.Effect<void, InvestigationPersistenceError>
}

export class InvestigationService extends Context.Service<InvestigationService, InvestigationServiceApi>()(
	"@maple/backend/services/InvestigationService",
	{
		make: Effect.gen(function* () {
			const database = yield* Database
			const starter = yield* InvestigationStarter

			const dbExecute = makeDbExecute(database, "InvestigationService", makePersistenceError)

			const iso = (ms: number) => decodeIsoSync(DateTime.formatIso(DateTime.makeUnsafe(ms)))

			const fallbackSnapshot = (subject: InvestigationSubject) =>
				new InvestigationSubjectSnapshot({
					title:
						subject.type === "freeform"
							? subject.title
							: subject.type === "fix_verification"
								? "Fix verification"
								: `${Str.toUpperCase(Str.slice(0, 1)(subject.incidentKind))}${Str.slice(1)(subject.incidentKind)} incident`,
					scope: null,
					status: "open",
					severity: null,
					facts:
						subject.type === "incident"
							? [
									new InvestigationSnapshotFact({
										label: "Incident",
										value: subject.incidentId,
									}),
								]
							: subject.type === "fix_verification"
								? [
										new InvestigationSnapshotFact({
											label: "Pull request",
											value: subject.pullRequestUrl,
										}),
									]
								: [],
					references: [],
					incidentStartedAt: null,
					incidentEndedAt: null,
				})

			const storedValueLabel = (value: unknown): string => {
				if (value === null) return "null"
				if (value === undefined) return "undefined"
				if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
					return String(value)
				}
				return "[stored JSON]"
			}

			const storedDataCorruption = (
				investigationId: InvestigationId,
				field: string,
				value: unknown,
				cause: unknown,
			) =>
				new InvestigationDataCorruptionError({
					message: `Stored investigation ${field} is invalid`,
					investigationId,
					field,
					value: storedValueLabel(value),
					cause,
				})

			const decodeStoredField = <S extends Schema.Top>(
				investigationId: InvestigationId,
				field: string,
				schema: S,
				value: unknown,
			): Effect.Effect<S["Type"], InvestigationDataCorruptionError, S["DecodingServices"]> =>
				Schema.decodeUnknownEffect(schema)(value).pipe(
					Effect.mapError((cause) => storedDataCorruption(investigationId, field, value, cause)),
				)

			const parseReport = (row: StoredInvestigationRow) =>
				row.reportJson == null
					? Effect.succeed(null)
					: decodeStoredField(row.id, "report", AiTriageResult, row.reportJson)

			// Progress degrades to null rather than failing the document: unlike `report`, it is not
			// part of what an investigation is, and losing it should not take the diagnosis down.
			const parseProgress = (row: StoredInvestigationRow) =>
				row.progressJson == null
					? Effect.succeed(null)
					: decodeStoredField(row.id, "progress", InvestigationProgress, row.progressJson).pipe(
							Effect.catchTag(
								"@maple/http/investigations/InvestigationDataCorruptionError",
								(error) =>
									Effect.logWarning(
										"Dropping an undecodable investigation progress record",
									).pipe(
										Effect.annotateLogs({
											investigationId: row.id,
											error: error.message,
										}),
										Effect.as(null),
									),
							),
						)

			const rowToDocument = Effect.fnUntraced(function* (row: StoredInvestigationRow) {
				const subject = yield* decodeStoredField(
					row.id,
					"subject",
					InvestigationSubject,
					row.subjectJson,
				)
				const snapshot =
					row.snapshotJson == null
						? fallbackSnapshot(subject)
						: yield* decodeStoredField(
								row.id,
								"snapshot",
								InvestigationSubjectSnapshot,
								row.snapshotJson,
							)
				const report = yield* parseReport(row)
				const progress = yield* parseProgress(row)
				return yield* Effect.try({
					try: () =>
						new InvestigationDocument({
							id: decodeIdSync(row.id),
							status: row.status,
							subject,
							snapshot,
							report,
							progress,
							model: row.model ?? null,
							severity: row.severity ?? null,
							confidence: row.confidence ?? null,
							seededBy: row.seededBy,
							createdBy: row.createdBy ?? null,
							inputTokens: row.inputTokens ?? null,
							outputTokens: row.outputTokens ?? null,
							error: row.error ?? null,
							createdAt: iso(row.createdAt),
							startedAt: row.startedAt === null ? null : iso(row.startedAt),
							diagnosedAt: row.diagnosedAt === null ? null : iso(row.diagnosedAt),
							updatedAt: iso(row.updatedAt),
						}),
					catch: (cause) => storedDataCorruption(row.id, "document", row.id, cause),
				})
			})

			const loadRow = (orgId: OrgId, id: InvestigationId) =>
				dbExecute((db) =>
					db.run(
						PG.from(Investigations)
							.select(selectStored)
							.where(($) => [$.orgId.eq(orgId), $.id.eq(id)])
							.limit(1),
					),
				).pipe(Effect.map((rows): StoredInvestigationRow | undefined => rows[0]))

			const documentFor = (_orgId: OrgId, row: StoredInvestigationRow) => rowToDocument(row)

			// Look up the single incident-anchored row (the partial unique index key).
			// Used for both the dedup fast-path and the concurrent-insert race loser.
			const loadIncidentRow = (orgId: OrgId, incidentKind: AiTriageIncidentKind, incidentId: string) =>
				dbExecute((db) =>
					db.run(
						PG.from(Investigations)
							.select(selectStored)
							.where(($) => [
								$.orgId.eq(orgId),
								$.incidentKind.eq(incidentKind),
								$.incidentId.eq(incidentId),
							])
							.limit(1),
					),
				).pipe(Effect.map((rows): StoredInvestigationRow | undefined => rows[0]))

			/**
			 * A row still claiming to be investigating long after its autonomous pass
			 * should have submitted a diagnosis. Checked before sweeping so a read
			 * doesn't issue an UPDATE that would match nothing — the investigation
			 * detail page polls every 3s, which otherwise turns every read into a write.
			 */
			const isStale = (row: StoredInvestigationRow, nowMs: number): boolean =>
				isInvestigationStale(row, nowMs)

			// An anomaly's AI triage is an investigation anchored on the incident: a (re)start
			// re-arms it, and the run's first settled status settles it once. Display-only: the status
			// it projects is already committed, so a failed settle is logged and dropped. It locks the
			// investigation rows that are still in that status and settles only theirs: a restart that
			// has since taken a row and re-armed its badge keeps its own, whoever's status change
			// arrives late.
			const settleAnomalyTriage = (
				orgId: OrgId,
				runs: ReadonlyArray<Pick<InvestigationRow, "incidentKind" | "incidentId">>,
				status: InvestigationStatus,
				nowMs: number,
			) => {
				const incidents = Arr.getSomes(
					Arr.map(runs, (run) =>
						run.incidentKind === "anomaly" && run.incidentId !== null
							? decodeAnomalyIncidentId(run.incidentId)
							: Option.none(),
					),
				)
				if (incidents.length === 0) return Effect.void
				const triageStatus = triageStatusFor(status)
				return dbExecute((db) =>
					db.transaction(
						Effect.gen(function* () {
							const taken = yield* db.run(
								PG.from(Investigations)
									.select("incidentId")
									.where(($) => [
										$.orgId.eq(orgId),
										$.incidentKind.eq("anomaly"),
										$.incidentId.in_(...incidents),
										$.status.eq(status),
									])
									.forUpdate(),
							)
							const live = new Set(Arr.map(taken, (row) => row.incidentId))
							const settled = Arr.filter(incidents, (id) => live.has(id))
							if (settled.length === 0) return
							// Settling only moves a triage not yet settled (a diagnosis can beat the
							// detector's `pending`), so a late or manual change cannot overwrite one.
							yield* db.run(
								PG.update(AnomalyIncidents)
									.set({ triageStatus, updatedAt: nowMs })
									.where(($) => [
										$.orgId.eq(orgId),
										$.id.in_(...settled),
										triageStatus === "pending"
											? undefined
											: $.triageStatus.in_("none", "pending"),
									]),
							)
						}),
					),
				).pipe(Effect.ignore({ log: "Warn", message: "Failed to settle anomaly triage status" }))
			}

			// Puts back what a start re-armed, when no pass is running to settle it. Only a badge still `pending`,
			// and to the value it had before, unless that value was itself unsettled and the row goes back to a
			// status that settles it: the start can take the row before the sweep's projection arrives, and the
			// projection then skips the row. A badge left `pending` beside a failed run says work is coming.
			// A row that goes back to `investigating` (never started) settles nothing, so there the prior value
			// stands: `none` is the detector not having asked yet.
			const restoreAnomalyTriage = (
				orgId: OrgId,
				prior: PriorTriage,
				db: MapleDb,
				status: InvestigationStatus,
			) =>
				db.run(
					PG.update(AnomalyIncidents)
						.set({
							triageStatus:
								status === "investigating" ||
								(prior.triageStatus !== "none" && prior.triageStatus !== "pending")
									? prior.triageStatus
									: triageStatusFor(status),
						})
						.where(($) => [$.orgId.eq(orgId), $.id.eq(prior.id), $.triageStatus.eq("pending")]),
				)

			const failStaleInvestigations = Effect.fnUntraced(function* (orgId: OrgId, nowMs: number) {
				const failed = yield* dbExecute((db) => sweepAbandonedInvestigations(db, nowMs, orgId))
				yield* settleAnomalyTriage(orgId, failed, "failed", nowMs)
			})

			/**
			 * Kick off the investigation's autonomous pass: one turn on the `ChatSession`
			 * Durable Object, which runs it inside itself. Nothing here keeps the turn
			 * alive, which is what makes it survive a cron tick's runtime being disposed.
			 */
			const sendAutonomousTurn = Effect.fnUntraced(function* (
				orgId: OrgId,
				doc: InvestigationDocument,
				nowMs: number,
				by: ManualStarter,
				autonomousTurns: number,
				priorTriage?: PriorTriage,
			) {
				const author = doc.createdBy ?? by.userId
				const started = yield* starter
					.startTurn({
						orgId,
						investigationId: doc.id,
						investigationPass: autonomousTurns,
						subject: doc.subject,
						snapshot: doc.snapshot,
						// Whoever wrote the subject and snapshot answers for the pass, held to the credential
						// that asked for it now: a restart by someone else never lends the author their role.
						startedBy: {
							kind: "person",
							...(author === null ? undefined : { userId: author }),
							roles: by.roles,
							permissions: by.permissions,
							mayReadDataSources: by.mayReadDataSources,
						},
						nowMs,
					})
					.pipe(Effect.mapError(makePersistenceError))
				if (started.started) return
				if (started.reason === "busy") {
					// A follow-up can own the slot. Undo only our reservation, never a later pass or verdict.
					yield* dbExecute((db) =>
						admitManualStart(
							db,
							orgId,
							Effect.gen(function* () {
								// Refund the quota fields even if a follow-up already filed a report.
								const [pass] = yield* db.run(
									PG.update(Investigations)
										.set({
											startedAt:
												doc.startedAt === null
													? null
													: DateTime.toEpochMillis(
															DateTime.makeUnsafe(doc.startedAt),
														),
											autonomousTurns: autonomousTurns - 1,
										})
										.where(($) => [
											$.orgId.eq(orgId),
											$.id.eq(doc.id),
											$.startedAt.eq(nowMs),
											$.autonomousTurns.eq(autonomousTurns),
										])
										.returning("status"),
								)
								// The UPDATE holds the row lock through both restorations.
								if (pass?.status !== "investigating") return
								yield* db.run(
									PG.update(Investigations)
										.set({
											status: doc.status,
											error: doc.error,
											updatedAt: DateTime.toEpochMillis(
												DateTime.makeUnsafe(doc.updatedAt),
											),
										})
										.where(($) => [$.orgId.eq(orgId), $.id.eq(doc.id)]),
								)
								if (priorTriage)
									yield* restoreAnomalyTriage(orgId, priorTriage, db, doc.status)
							}),
						),
					)
					return yield* new InvestigationStartFailedError({
						message: "This investigation already has a turn in flight.",
					})
				}
				// The starter failed the row: nothing is running to settle the badge the reservation re-armed.
				// Put it back under the admission lock, and only while the row is still that failed
				// reservation: a restart that already took it re-armed the badge for its own pass.
				if (priorTriage) {
					yield* dbExecute((db) =>
						admitManualStart(
							db,
							orgId,
							Effect.gen(function* () {
								// Locked: a status change that commits first then projects its own badge afterwards.
								const [row] = yield* db.run(
									PG.from(Investigations)
										.select("status", "autonomousTurns")
										.where(($) => [$.orgId.eq(orgId), $.id.eq(doc.id)])
										.limit(1)
										.forUpdate(),
								)
								if (row?.status !== "failed" || row.autonomousTurns !== autonomousTurns)
									return
								yield* restoreAnomalyTriage(orgId, priorTriage, db, "failed")
							}),
						),
					)
				}
				if (started.reason === "no_binding") {
					return yield* new InvestigationAgentUnavailableError({
						message: "The investigation agent is temporarily unavailable.",
					})
				}
				return yield* new InvestigationStartFailedError({
					message: "The investigation agent could not start a turn.",
				})
			})

			const listInvestigations: InvestigationServiceApi["listInvestigations"] = Effect.fn(
				"InvestigationService.listInvestigations",
			)(function* (orgId, opts) {
				yield* Effect.annotateCurrentSpan({ orgId })
				const selectPage = dbExecute((db) =>
					db.run(
						PG.from(Investigations)
							.select(selectStored)
							.where(($) => [
								$.orgId.eq(orgId),
								opts.issueId ? $.issueId.eq(opts.issueId) : undefined,
								opts.incidentKind ? $.incidentKind.eq(opts.incidentKind) : undefined,
								opts.incidentId ? $.incidentId.eq(opts.incidentId) : undefined,
								opts.status ? $.status.eq(opts.status) : undefined,
							])
							.orderBy(($) => [
								[$.createdAt, "desc"],
								[$.id, "desc"],
							])
							.limit(opts.limit ?? 50)
							.offset(opts.offset ?? 0),
					),
				)
				const firstPage = yield* selectPage
				const nowMs = yield* Clock.currentTimeMillis
				const rows = Arr.some(firstPage, (row) => isStale(row, nowMs))
					? yield* failStaleInvestigations(orgId, nowMs).pipe(Effect.andThen(selectPage))
					: firstPage
				return new InvestigationsListResponse({
					investigations: yield* Effect.forEach(rows, (row) => rowToDocument(row)),
				})
			})

			const getInvestigation: InvestigationServiceApi["getInvestigation"] = Effect.fn(
				"InvestigationService.getInvestigation",
			)(function* (orgId, id) {
				yield* Effect.annotateCurrentSpan({ orgId, "maple.investigation.id": id })
				const row = yield* loadRow(orgId, id)
				if (!row) {
					return yield* new InvestigationNotFoundError({
						message: `No such investigation: '${id}'`,
					})
				}
				const nowMs = yield* Clock.currentTimeMillis
				if (!isStale(row, nowMs)) return yield* documentFor(orgId, row)
				yield* failStaleInvestigations(orgId, nowMs)
				const settled = yield* loadRow(orgId, id)
				return yield* documentFor(orgId, settled ?? row)
			})

			const createInvestigation: InvestigationServiceApi["createInvestigation"] = Effect.fn(
				"InvestigationService.createInvestigation",
			)(function* (orgId, userId, request) {
				yield* Effect.annotateCurrentSpan({
					orgId,
					"maple.investigation.subject_type": request.subject.type,
				})
				const nowMs = yield* Clock.currentTimeMillis
				const subject = request.subject

				// Incident-anchored investigations dedup to one row per incident: if one
				// already exists, return it (re-opening the same war-room) instead of
				// creating a duplicate. Free-form investigations are always new.
				if (subject.type === "incident") {
					const existing = yield* loadIncidentRow(orgId, subject.incidentKind, subject.incidentId)
					if (existing) return yield* documentFor(orgId, existing)
				}

				const id = newInvestigationId()
				const incidentColumns =
					subject.type === "incident"
						? {
								incidentKind: subject.incidentKind,
								incidentId: subject.incidentId,
								issueId: subject.issueId ?? null,
							}
						: { incidentKind: null, incidentId: null, issueId: null }

				// `onConflictDoNothing` makes the dedup race-safe: two concurrent
				// incident-open seeds both pass the SELECT above, but the partial unique
				// index (org, kind, incident_id) lets only one INSERT win. The loser gets
				// no returned row and re-reads the winner instead of surfacing a 503.
				const inserted = yield* dbExecute((db) =>
					db.run(
						PG.insertInto(Investigations)
							.values({
								id,
								orgId,
								status: "investigating",
								seededBy: userId ? "user" : "system",
								subjectJson: subject,
								snapshotJson: request.snapshot ?? fallbackSnapshot(subject),
								...incidentColumns,
								createdBy: userId,
								createdAt: nowMs,
								updatedAt: nowMs,
							})
							.onConflictDoNothing()
							.returning("id"),
					),
				)

				if (inserted.length === 0) {
					if (subject.type === "incident") {
						const winner = yield* loadIncidentRow(orgId, subject.incidentKind, subject.incidentId)
						if (winner) return yield* documentFor(orgId, winner)
					}
					return yield* new InvestigationPersistenceError({
						message: "Investigation insert conflicted with no resolvable row",
					})
				}

				const row = yield* loadRow(orgId, id)
				if (!row) {
					return yield* new InvestigationPersistenceError({
						message: "Investigation row missing after insert",
					})
				}
				return yield* documentFor(orgId, row)
			})

			const createAndStartInvestigation: InvestigationServiceApi["createAndStartInvestigation"] =
				Effect.fn("InvestigationService.createAndStartInvestigation")(function* (orgId, by, request) {
					const userId = by.userId
					yield* Effect.annotateCurrentSpan({
						orgId,
						"maple.investigation.subject_type": request.subject.type,
						"maple.investigation.creation_source": "manual",
					})
					const nowMs = yield* Clock.currentTimeMillis
					yield* failStaleInvestigations(orgId, nowMs)
					if (request.subject.type === "incident") {
						const existing = yield* loadIncidentRow(
							orgId,
							request.subject.incidentKind,
							request.subject.incidentId,
						)
						if (
							existing &&
							(existing.status !== "investigating" || existing.startedAt !== null)
						) {
							return yield* documentFor(orgId, existing)
						}
					}
					const doc = yield* createInvestigation(orgId, userId, request)
					// A manual start spends the day's budget but is never refused by it.
					const [claimed] = yield* dbExecute((db) =>
						admitManualStart(
							db,
							orgId,
							db.run(
								PG.update(Investigations)
									.set(($) => ({
										startedAt: nowMs,
										autonomousTurns: $.autonomousTurns.add(1),
										updatedAt: nowMs,
									}))
									.where(($) => [
										$.orgId.eq(orgId),
										$.id.eq(doc.id),
										$.status.eq("investigating"),
										$.startedAt.isNull(),
									])
									.returning("autonomousTurns"),
							),
						),
					)
					if (!claimed) return doc
					yield* sendAutonomousTurn(orgId, doc, nowMs, by, claimed.autonomousTurns)
					// Maple's own `investigation_started` product event, projected from this span.
					yield* Effect.annotateCurrentSpan(
						productEventSpanAttributes({
							name: "investigation_started",
							userId: userId ?? "",
							groupId: orgId,
							props: { subject_type: request.subject.type },
						}),
					)
					return yield* getInvestigation(orgId, doc.id).pipe(
						Effect.catchTag("@maple/http/investigations/InvestigationNotFoundError", () =>
							Effect.fail(
								new InvestigationPersistenceError({
									message: "Investigation row disappeared after autonomous start",
								}),
							),
						),
					)
				})

			const restartInvestigation: InvestigationServiceApi["restartInvestigation"] = Effect.fn(
				"InvestigationService.restartInvestigation",
			)(function* (orgId, id, by) {
				yield* Effect.annotateCurrentSpan({ orgId, "maple.investigation.id": id })
				const nowMs = yield* Clock.currentTimeMillis
				const existing = yield* getInvestigation(orgId, id)
				// A run in flight is not restarted underneath itself; a stale one was failed by the read
				// above, and one whose start never claimed it (no `startedAt`) is not in flight.
				const restarted = yield* dbExecute((db) =>
					admitManualStart(
						db,
						orgId,
						Effect.gen(function* () {
							const pass = yield* transitionRow(
								{
									table: "investigations",
									id,
									from: INVESTIGATION_TRANSITIONS.restart.from,
									to: "investigating",
								},
								(from) =>
									db.run(
										PG.update(Investigations)
											.set(($) => ({
												status: "investigating",
												error: null,
												startedAt: nowMs,
												autonomousTurns: $.autonomousTurns.add(1),
												updatedAt: nowMs,
											}))
											.where(($) => [
												$.orgId.eq(orgId),
												$.id.eq(id),
												// Only from the status read above, so a concurrent resolve is a conflict.
												$.status.eq(existing.status),
												$.updatedAt.eq(
													DateTime.toEpochMillis(
														DateTime.makeUnsafe(existing.updatedAt),
													),
												),
												PG.or(
													$.status.in_(...from),
													PG.and(
														$.status.eq("investigating"),
														$.startedAt.isNull(),
													),
												),
											])
											.returning("incidentKind", "incidentId", "autonomousTurns"),
									),
							)
							// Commit pending with the reservation: there is no post-RPC projection to lose.
							const anomaly =
								pass.incidentKind === "anomaly"
									? decodeAnomalyIncidentId(pass.incidentId)
									: Option.none()
							if (Option.isNone(anomaly))
								return { autonomousTurns: pass.autonomousTurns, priorTriage: undefined }
							const [priorTriage] = yield* db.run(
								PG.from(AnomalyIncidents)
									.select("id", "triageStatus")
									.where(($) => [$.orgId.eq(orgId), $.id.eq(anomaly.value)])
									.forUpdate(),
							)
							if (priorTriage)
								yield* db.run(
									PG.update(AnomalyIncidents)
										.set({ triageStatus: "pending" })
										.where(($) => [$.orgId.eq(orgId), $.id.eq(priorTriage.id)]),
								)
							return { autonomousTurns: pass.autonomousTurns, priorTriage }
						}),
					),
				).pipe(
					Effect.catchTag("@maple/backend/TransitionConflictError", () =>
						Effect.fail(
							new InvestigationTransitionError({
								message:
									existing.status === "investigating"
										? "This investigation is still running; wait for it to finish before restarting it."
										: "The investigation changed while restarting it. Reload and retry.",
								investigationId: id,
								fromStatus: existing.status,
								toStatus: "investigating",
							}),
						),
					),
				)
				yield* sendAutonomousTurn(
					orgId,
					existing,
					nowMs,
					by,
					restarted.autonomousTurns,
					restarted.priorTriage,
				)
				return yield* getInvestigation(orgId, id)
			})

			const updateStatus: InvestigationServiceApi["updateStatus"] = Effect.fn(
				"InvestigationService.updateStatus",
			)(function* (orgId, id, status) {
				yield* Effect.annotateCurrentSpan({
					orgId,
					"maple.investigation.id": id,
					"maple.investigation.status": status,
				})
				const nowMs = yield* Clock.currentTimeMillis
				const current = yield* loadRow(orgId, id)
				if (!current) {
					return yield* new InvestigationNotFoundError({
						message: `No such investigation: '${id}'`,
					})
				}
				const fromStatus = current.status
				const refuse = (message: string) =>
					new InvestigationTransitionError({
						message,
						investigationId: id,
						fromStatus,
						toStatus: status,
					})
				const decision = decideManualStatusChange(
					{
						status: fromStatus,
						failed: current.error !== null,
						diagnosed: current.diagnosedAt !== null,
						hasReport: current.reportJson !== null,
					},
					status,
				)
				if (decision._tag === "Unchanged") return yield* documentFor(orgId, current)
				if (decision._tag === "Refused") return yield* refuse(decision.message)
				const updated = yield* dbExecute((db) =>
					transitionRow({ table: "investigations", id, from: [fromStatus], to: status }, (from) =>
						db.run(
							PG.update(Investigations)
								.set({ status, updatedAt: nowMs })
								.where(($) => [$.orgId.eq(orgId), $.id.eq(id), $.status.in_(...from)])
								.returning("id", "incidentKind", "incidentId"),
						),
					),
				).pipe(
					Effect.catchTag("@maple/backend/TransitionConflictError", () =>
						Effect.fail(refuse("The investigation changed while updating it. Reload and retry.")),
					),
				)
				yield* settleAnomalyTriage(orgId, [updated], status, nowMs)
				const row = yield* loadRow(orgId, id)
				if (!row) {
					return yield* new InvestigationNotFoundError({
						message: `No such investigation: '${id}'`,
					})
				}
				return yield* documentFor(orgId, row)
			})

			/**
			 * The `submit_diagnosis` write path. Persists the structured
			 * report onto the investigation row, then applies the incident-side
			 * effects (severity + issue timeline) and tracks token usage — all
			 * idempotent on the investigation id so a re-diagnosis or retry can't
			 * duplicate them.
			 */
			const submitDiagnosis: InvestigationServiceApi["submitDiagnosis"] = Effect.fn(
				"InvestigationService.submitDiagnosis",
			)(function* (orgId, id, request, investigationPass) {
				yield* Effect.annotateCurrentSpan({ orgId, "maple.investigation.id": id })
				const nowMs = yield* Clock.currentTimeMillis
				const row = yield* loadRow(orgId, id)
				if (!row) {
					return yield* new InvestigationNotFoundError({
						message: `No such investigation: '${id}'`,
					})
				}

				const result = request.report
				const model = request.model ?? row.model ?? null
				const inputTokens = request.inputTokens ?? row.inputTokens ?? null
				const outputTokens = request.outputTokens ?? row.outputTokens ?? null

				// A close-out's report is a partial by construction: the pass ended without
				// one, and what the close-out files is what it had. It lands as
				// `inconclusive`, and never touches the linked issue.
				// `provideService(Database, database)`: the shared writers carry Database
				// in R, while this service's API effects are R = never.
				const write =
					request.partial === true
						? applyInconclusiveWrites({
								orgId,
								investigationId: id,
								investigationPass,
								report: result,
								model,
								inputTokens,
								outputTokens,
								nowMs,
							})
						: applyDiagnosisWrites({
								orgId,
								investigationId: id,
								investigationPass,
								report: result,
								issueId: row.issueId ?? null,
								subjectType: subjectTypeOf(row.subjectJson),
								model,
								inputTokens,
								outputTokens,
								nowMs,
								...(request.turnId === undefined ? undefined : { turnId: request.turnId }),
							})
				const outcome = yield* write.pipe(
					Effect.mapError(makePersistenceError),
					Effect.provideService(Database, database),
				)
				if (outcome === "applied") {
					yield* settleAnomalyTriage(
						orgId,
						[row],
						request.partial === true ? "inconclusive" : "diagnosed",
						nowMs,
					)
					// Wake any active alert flow run waiting on this investigation without waiting for its poll,
					// and record a durable deferred completion so an in-flight tick suspending right now
					// detects the unseen wake instead of overwriting `nextWakeAt` with its poll ceiling.
					yield* dbExecute((db) =>
						Effect.gen(function* () {
							const woken = yield* db.run(
								PG.update(AlertFlowRuns)
									.set({ nextWakeAt: nowMs, updatedAt: nowMs })
									.where(($) => [
										$.orgId.eq(orgId),
										$.investigationId.eq(id),
										$.status.in_("running", "incident_open"),
									])
									.returning("id"),
							)
							if (Arr.isReadonlyArrayNonEmpty(woken)) {
								yield* completeDeferredForActiveRuns(db, {
									orgId,
									runIds: Arr.map(woken, (row) => row.id),
									deferred: diagnosisReadyDeferred(id),
									exit: Exit.succeed({ submittedAtMs: nowMs }),
									nowMs,
								})
							}
							return woken.length
						}),
					).pipe(
						Effect.tap((wokenCount) =>
							Effect.annotateCurrentSpan({ "maple.alert_flow.woken_runs": wokenCount }),
						),
						Effect.ignore({
							log: "Warn",
							message: "Failed to wake alert flow runs for diagnosis",
						}),
					)
				}

				// Deliberately does NOT meter. `request.inputTokens`/`outputTokens` are persisted onto
				// the row above for display, but the charge is raised per *turn* in
				// `chat/turn-runner.ts` — see `meterTurn`. Every caller that supplies usage here is a
				// chat-session turn, and the runner meters that turn in full, including whatever it
				// spends after this call. Metering here as well double-billed the turn; metering here
				// *instead* under-billed it, because this key is the investigation id: a superseding
				// diagnosis deduplicates against the first, so every follow-up turn (and every turn
				// that failed before reaching this tool) was free. This path also carries no usage at
				// all when reached over internal RPC, which never populates those fields.

				const updated = yield* loadRow(orgId, id)
				// A report that did not land was not recorded, whatever kept it out: a newer pass owns the
				// row, or the row no longer takes one (failed by the stale sweep or by a restart's rollback,
				// resolved by a person). Say so, for a pass and for an attended follow-up alike: a caller
				// that reads any document as success ends its turn believing the report landed.
				if (outcome !== "applied") {
					const superseded = outcome === "superseded"
					return yield* new InvestigationTransitionError({
						message: superseded
							? "This investigation was restarted: a newer pass owns it, and this report was not recorded."
							: `This investigation is ${updated?.status ?? "no longer investigating"}; this report was not recorded.`,
						investigationId: id,
						fromStatus: superseded ? "investigating" : (updated?.status ?? "failed"),
						toStatus: request.partial === true ? "inconclusive" : "diagnosed",
					})
				}
				return yield* documentFor(orgId, updated ?? row)
			})

			const recordProgress: InvestigationServiceApi["recordProgress"] = Effect.fn(
				"InvestigationService.recordProgress",
			)(function* (orgId, id, progress, investigationPass) {
				yield* Effect.annotateCurrentSpan({
					orgId,
					"maple.investigation.id": id,
					"maple.investigation.step_count": progress.stepCount,
				})
				// `updatedAt` is left alone: the hub sorts on it, and bumping it every heartbeat would
				// walk a running row up the list under the reader. Liveness is `progress.updatedAt`.
				yield* dbExecute((db) =>
					db.run(
						PG.update(Investigations)
							.set({ progressJson: progress })
							.where(($) => [
								$.orgId.eq(orgId),
								$.id.eq(id),
								$.status.eq("investigating"),
								...(investigationPass === undefined
									? []
									: [$.autonomousTurns.eq(investigationPass)]),
							]),
					),
				)
			})

			const failInvestigation: InvestigationServiceApi["failInvestigation"] = Effect.fn(
				"InvestigationService.failInvestigation",
			)(function* (orgId, id, error, investigationPass) {
				yield* Effect.annotateCurrentSpan({ orgId, "maple.investigation.id": id })
				const nowMs = yield* Clock.currentTimeMillis
				const failed = yield* dbExecute((db) =>
					db.run(
						PG.update(Investigations)
							.set({ status: "failed", error, updatedAt: nowMs })
							.where(($) => [
								$.orgId.eq(orgId),
								$.id.eq(id),
								$.status.eq("investigating"),
								...(investigationPass === undefined
									? []
									: [$.autonomousTurns.eq(investigationPass)]),
							])
							.returning("incidentKind", "incidentId"),
					),
				)
				yield* settleAnomalyTriage(orgId, failed, "failed", nowMs)
			})

			return {
				listInvestigations,
				getInvestigation,
				createInvestigation,
				createAndStartInvestigation,
				restartInvestigation,
				updateStatus,
				submitDiagnosis,
				recordProgress,
				failInvestigation,
			} satisfies InvestigationServiceApi
		}),
	},
) {
	static readonly layer = Layer.effect(this, this.make).pipe(Layer.provide(InvestigationStarter.layer))
}
