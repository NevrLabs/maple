-- metadata
CREATE TABLE IF NOT EXISTS "cost_connections" (
	"id" text NOT NULL,
	"org_id" text NOT NULL,
	"provider" text NOT NULL,
	"secret_ciphertext" text NOT NULL,
	"secret_iv" text NOT NULL,
	"secret_tag" text NOT NULL,
	"account_id" text NOT NULL,
	"account_label" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by" text NOT NULL,
	CONSTRAINT "cost_connections_pkey" PRIMARY KEY ("id")
);
--> statement-breakpoint
-- metadata
CREATE TABLE IF NOT EXISTS "cost_sources" (
	"id" text NOT NULL,
	"org_id" text NOT NULL,
	"provider" text NOT NULL,
	"connection_ref" text NOT NULL,
	"account_id" text NOT NULL,
	"enabled" boolean NOT NULL DEFAULT true,
	"watermark_date" text,
	"backfill_date" text,
	"last_synced_at" timestamp with time zone,
	"last_settled_at" timestamp with time zone,
	"last_error" text,
	"last_error_reason" text,
	"lease_until" timestamp with time zone,
	"next_attempt_at" timestamp with time zone,
	"consecutive_failures" integer NOT NULL DEFAULT 0,
	"requests_month" text,
	"requests_count" integer NOT NULL DEFAULT 0,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "cost_sources_pkey" PRIMARY KEY ("id")
);
--> statement-breakpoint
-- metadata
CREATE TABLE IF NOT EXISTS "openrouter_cost_connections" (
	"id" text NOT NULL,
	"org_id" text NOT NULL,
	"key_ciphertext" text NOT NULL,
	"key_iv" text NOT NULL,
	"key_tag" text NOT NULL,
	"key_label" text NOT NULL,
	"account_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by" text NOT NULL,
	CONSTRAINT "openrouter_cost_connections_pkey" PRIMARY KEY ("id")
);
--> statement-breakpoint
-- metadata
CREATE TABLE IF NOT EXISTS "org_model_providers" (
	"org_id" text NOT NULL,
	"provider" text NOT NULL,
	"protocol" text,
	"base_url" text,
	"model" text,
	"credential" text NOT NULL,
	"key_ciphertext" text,
	"key_iv" text,
	"key_tag" text,
	"key_hint" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by" text NOT NULL,
	CONSTRAINT "org_model_providers_pkey" PRIMARY KEY ("org_id")
);
--> statement-breakpoint
-- metadata
CREATE TABLE IF NOT EXISTS "status_page_custom_domains" (
	"page_id" text NOT NULL,
	"org_id" text NOT NULL,
	"hostname" text NOT NULL,
	"status" text NOT NULL,
	"cloudflare_hostname_id" text,
	"cloudflare_route_id" text,
	"dns_records" jsonb NOT NULL DEFAULT '[]',
	"last_error" text,
	"last_checked_at" timestamp with time zone,
	"activated_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "status_page_custom_domains_pkey" PRIMARY KEY ("page_id")
);
--> statement-breakpoint
-- metadata
CREATE TABLE IF NOT EXISTS "vercel_connections" (
	"id" text NOT NULL,
	"org_id" text NOT NULL,
	"source_id" text NOT NULL,
	"team_id" text NOT NULL,
	"team_slug" text NOT NULL,
	"team_name" text NOT NULL,
	"token_ciphertext" text NOT NULL,
	"token_iv" text NOT NULL,
	"token_tag" text NOT NULL,
	"connected_by_user_id" text NOT NULL,
	"project_scope" text NOT NULL,
	"project_ids" jsonb NOT NULL DEFAULT '[]',
	"sampling_rate" double precision NOT NULL DEFAULT 1,
	"logs_enabled" boolean NOT NULL DEFAULT true,
	"traces_enabled" boolean NOT NULL DEFAULT true,
	"ai_gateway_enabled" boolean NOT NULL DEFAULT true,
	"speed_insights_enabled" boolean NOT NULL DEFAULT false,
	"web_analytics_enabled" boolean NOT NULL DEFAULT false,
	"audit_log_enabled" boolean NOT NULL DEFAULT false,
	"log_drain_id" text,
	"trace_drain_id" text,
	"ai_gateway_drain_id" text,
	"speed_insights_drain_id" text,
	"web_analytics_drain_id" text,
	"audit_log_drain_id" text,
	"log_drain_state" jsonb,
	"trace_drain_state" jsonb,
	"ai_gateway_drain_state" jsonb,
	"speed_insights_drain_state" jsonb,
	"web_analytics_drain_state" jsonb,
	"audit_log_drain_state" jsonb,
	"drain_key_hash" text,
	"auth_failed_at" timestamp with time zone,
	"discovered_at" timestamp with time zone,
	"deployments_watermark_at" timestamp with time zone,
	"lease_until" timestamp with time zone,
	"hold_until" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"last_error" text,
	"last_error_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "vercel_connections_pkey" PRIMARY KEY ("id")
);
--> statement-breakpoint
-- metadata
CREATE TABLE IF NOT EXISTS "vercel_deployments" (
	"id" text NOT NULL,
	"org_id" text NOT NULL,
	"connection_id" text NOT NULL,
	"project_id" text NOT NULL,
	"deployment_id" text NOT NULL,
	"url" text NOT NULL,
	"target" text,
	"state" text NOT NULL,
	"branch" text,
	"commit_sha" text,
	"commit_message" text,
	"creator" text,
	"error_code" text,
	"error_message" text,
	"created_at_vercel" timestamp with time zone NOT NULL,
	"building_at" timestamp with time zone,
	"ready_at" timestamp with time zone,
	"inspector_url" text,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "vercel_deployments_pkey" PRIMARY KEY ("id")
);
--> statement-breakpoint
-- metadata
CREATE TABLE IF NOT EXISTS "vercel_projects" (
	"id" text NOT NULL,
	"org_id" text NOT NULL,
	"connection_id" text NOT NULL,
	"project_id" text NOT NULL,
	"name" text NOT NULL,
	"framework" text,
	"production_deployment_id" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "vercel_projects_pkey" PRIMARY KEY ("id")
);
--> statement-breakpoint
-- metadata
ALTER TABLE "alert_rules" ADD COLUMN IF NOT EXISTS "audit_filters_json" jsonb;
--> statement-breakpoint
-- metadata
ALTER TABLE "alert_rules" ADD COLUMN IF NOT EXISTS "audit_count_from" timestamp with time zone;
--> statement-breakpoint
-- metadata
ALTER TABLE "gcp_connectors" ADD COLUMN IF NOT EXISTS "metrics_hold_until" timestamp with time zone;
--> statement-breakpoint
-- metadata
ALTER TABLE "gcp_connectors" ADD COLUMN IF NOT EXISTS "metrics_polled_at" timestamp with time zone;
--> statement-breakpoint
-- metadata
ALTER TABLE "planetscale_poll_state" ADD COLUMN IF NOT EXISTS "hold_until" timestamp with time zone;
--> statement-breakpoint
-- metadata
ALTER TABLE "pr_reviews" ADD COLUMN IF NOT EXISTS "cost_microusd" integer;
--> statement-breakpoint
-- metadata
ALTER TABLE "railway_connections" ADD COLUMN IF NOT EXISTS "hold_until" timestamp with time zone;
--> statement-breakpoint
-- metadata
ALTER TABLE "status_page_cleanups" ADD COLUMN IF NOT EXISTS "hostname" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "status_page_cleanups" ADD COLUMN IF NOT EXISTS "cloudflare_hostname_id" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "status_page_cleanups" ADD COLUMN IF NOT EXISTS "cloudflare_route_id" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "status_pages" ADD COLUMN IF NOT EXISTS "logo_dark_url" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "status_pages" ADD COLUMN IF NOT EXISTS "favicon_url" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "status_pages" ADD COLUMN IF NOT EXISTS "support_url" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "status_pages" ADD COLUMN IF NOT EXISTS "visibility" text NOT NULL DEFAULT 'public';
--> statement-breakpoint
-- metadata
ALTER TABLE "status_pages" ADD COLUMN IF NOT EXISTS "password_hash" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "supabase_project_insights" ADD COLUMN IF NOT EXISTS "hold_until" timestamp with time zone;
--> statement-breakpoint
-- metadata
ALTER TABLE "supabase_projects" ADD COLUMN IF NOT EXISTS "logs_hold_until" timestamp with time zone;
--> statement-breakpoint
-- metadata
ALTER TABLE "uptime_monitors" ADD COLUMN IF NOT EXISTS "headers_ciphertext" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "uptime_monitors" ADD COLUMN IF NOT EXISTS "headers_iv" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "uptime_monitors" ADD COLUMN IF NOT EXISTS "headers_tag" text;
--> statement-breakpoint
-- metadata
ALTER TABLE "status_page_cleanups" ALTER COLUMN "slug" DROP NOT NULL;
--> statement-breakpoint
-- metadata
CREATE UNIQUE INDEX IF NOT EXISTS "cost_connections_org_provider_idx" ON "cost_connections" USING btree ("org_id", "provider");
--> statement-breakpoint
-- metadata
CREATE UNIQUE INDEX IF NOT EXISTS "cost_sources_org_provider_ref_idx" ON "cost_sources" USING btree ("org_id", "provider", "connection_ref");
--> statement-breakpoint
-- metadata
CREATE UNIQUE INDEX IF NOT EXISTS "openrouter_cost_connections_org_idx" ON "openrouter_cost_connections" USING btree ("org_id");
--> statement-breakpoint
-- metadata
CREATE INDEX IF NOT EXISTS "status_page_custom_domains_checked_idx" ON "status_page_custom_domains" USING btree ("last_checked_at");
--> statement-breakpoint
-- metadata
CREATE UNIQUE INDEX IF NOT EXISTS "status_page_custom_domains_hostname_unq" ON "status_page_custom_domains" USING btree ("hostname");
--> statement-breakpoint
-- metadata
CREATE INDEX IF NOT EXISTS "status_page_custom_domains_org_idx" ON "status_page_custom_domains" USING btree ("org_id");
--> statement-breakpoint
-- metadata
CREATE INDEX IF NOT EXISTS "status_page_incidents_open_maintenance_idx" ON "status_page_incidents" USING btree ("scheduled_start") WHERE "kind" = 'maintenance' and "resolved_at" is null;
--> statement-breakpoint
-- metadata
CREATE UNIQUE INDEX IF NOT EXISTS "vercel_connections_org_idx" ON "vercel_connections" USING btree ("org_id");
--> statement-breakpoint
-- metadata
CREATE INDEX IF NOT EXISTS "vercel_connections_source_idx" ON "vercel_connections" USING btree ("source_id");
--> statement-breakpoint
-- metadata
CREATE UNIQUE INDEX IF NOT EXISTS "vercel_deployments_org_deployment_idx" ON "vercel_deployments" USING btree ("org_id", "deployment_id");
--> statement-breakpoint
-- metadata
CREATE INDEX IF NOT EXISTS "vercel_deployments_org_project_created_idx" ON "vercel_deployments" USING btree ("org_id", "project_id", "created_at_vercel");
--> statement-breakpoint
-- metadata
CREATE UNIQUE INDEX IF NOT EXISTS "vercel_projects_org_project_idx" ON "vercel_projects" USING btree ("org_id", "project_id");
--> statement-breakpoint
-- metadata
ALTER TABLE "status_page_custom_domains" ADD CONSTRAINT "status_page_custom_domains_page_id_status_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "status_pages" ("id") ON DELETE CASCADE;
--> statement-breakpoint
-- metadata
ALTER TABLE "vercel_connections" ADD CONSTRAINT "vercel_connections_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "sources" ("id") ON DELETE CASCADE;

-- Data the regenerated chain folded in: holds that a deploy must not lift. Each is guarded,
-- so re-running it on a database that already moved them changes nothing.
--> statement-breakpoint
UPDATE "railway_connections" SET "hold_until" = "lease_until", "lease_until" = NULL WHERE "lease_until" > now() + interval '4 minutes';
--> statement-breakpoint
UPDATE "gcp_connectors" SET "metrics_polled_at" = LEAST("metrics_lease_until" - interval '4 minutes', now()) WHERE "metrics_lease_until" IS NOT NULL;
--> statement-breakpoint
UPDATE "gcp_connectors" SET "metrics_hold_until" = "metrics_lease_until", "metrics_lease_until" = NULL WHERE "metrics_lease_until" > now() + interval '4 minutes';
--> statement-breakpoint
UPDATE "gcp_connectors" SET "metrics_lease_until" = NULL WHERE "metrics_lease_until" <= now();
--> statement-breakpoint
UPDATE "vercel_connections" SET "hold_until" = "lease_until", "lease_until" = NULL WHERE "lease_until" > now() + interval '4 minutes';
--> statement-breakpoint
UPDATE "supabase_projects" SET "logs_hold_until" = "logs_lease_until", "logs_lease_until" = NULL WHERE "logs_lease_until" > now() + interval '3 minutes';
