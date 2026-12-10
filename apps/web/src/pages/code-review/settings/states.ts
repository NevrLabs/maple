/** The Settings tab's states, as answers and steps both page versions are drawn from. */
import {
	GithubIntegrationStatus,
	GithubPrReviewConfigResponse,
	GithubPrReviewSettingsResponse,
} from "@maple/domain/http"
import * as Policy from "@maple/domain/policy"
import type { LoadFailure } from "@maple/views/data/load-failure"
import { Array as Arr, Schema } from "effect"
import { failure } from "../analytics/states"
import { githubStatusOf } from "../fixture-data"

export type Answer<A> = Readonly<{ ok: A }> | Readonly<{ failed: LoadFailure }>

export type SettingsAnswers = Readonly<{
	/** The settings read; absent keeps it loading. */
	settings?: Answer<GithubPrReviewSettingsResponse> | undefined
	/** The GitHub status read; absent keeps it loading. */
	github?: Answer<GithubIntegrationStatus> | undefined
	/** The viewer's grants; every permission when absent (self-hosted). */
	grants?: ReadonlyArray<Policy.Permission> | undefined
	/** A model was picked and its save has not answered. */
	isSavingModel?: boolean | undefined
	/** Edits to the default rules' text fields. */
	defaultsEdit?: Readonly<{ instructions?: string; dailyLimit?: string }> | undefined
	/** Save was clicked on the default rules: still in flight, or failed. */
	defaultsSave?: "saving" | "failed" | undefined
	/** The repository (by index in the status) whose switch is in flight. */
	busyRepo?: number | undefined
	repoSearch?: string | undefined
	repoFilter?: "all" | "reviewed" | "off" | undefined
	/** The repository (by index) whose rules dialog is open, and its config read (absent: loading). */
	configure?:
		| Readonly<{ repo: number; config?: Answer<GithubPrReviewConfigResponse> | undefined }>
		| undefined
}>

export const SETTINGS = Schema.decodeSync(GithubPrReviewSettingsResponse)({
	settings: {
		model: "openai/gpt-6-luna",
		defaults: { instructions: "Check OrgId on every query.", dailyLimit: 40, reviewDrafts: true },
	},
})

/** No settings saved: the Maple default model, built-in rules. */
export const EMPTY_SETTINGS = Schema.decodeSync(GithubPrReviewSettingsResponse)({ settings: {} })

/** `githubStatusOf` with the given repositories made public. */
const withPublic = (status: GithubIntegrationStatus, publicIndexes: ReadonlyArray<number>) =>
	Schema.decodeSync(GithubIntegrationStatus)({
		...Schema.encodeSync(GithubIntegrationStatus)(status),
		repositories: Arr.map(
			Schema.encodeSync(GithubIntegrationStatus)(status).repositories,
			(repo, index) => ({
				...repo,
				isPrivate: !publicIndexes.includes(index),
			}),
		),
	})

export const STATUS = withPublic(
	githubStatusOf([
		{ name: "checkout", reviewed: true },
		{ name: "payments", reviewed: true },
		{ name: "docs", reviewed: false },
	]),
	[0],
)

/** Past the search threshold, so the list has its toolbar. */
export const MANY = githubStatusOf(
	Arr.map(
		["api", "billing", "checkout", "docs", "infra", "ingest", "mobile", "payments", "web"],
		(name, index) => ({
			name,
			reviewed: index % 3 === 0,
		}),
	),
)
export const REPO_CONFIG = Schema.decodeSync(GithubPrReviewConfigResponse)({
	config: { instructions: "Payments code: check idempotency keys.", minInlineSeverity: "critical" },
})
const settings = { ok: SETTINGS } as const