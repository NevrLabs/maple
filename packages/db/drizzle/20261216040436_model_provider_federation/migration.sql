-- metadata
ALTER TABLE "org_model_providers" ADD COLUMN IF NOT EXISTS "federation" jsonb;
