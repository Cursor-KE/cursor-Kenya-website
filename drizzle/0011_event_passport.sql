ALTER TABLE "luma_events" ADD COLUMN IF NOT EXISTS "calendar_id" text;
ALTER TABLE "luma_events" ADD COLUMN IF NOT EXISTS "location_type" text;
ALTER TABLE "luma_events" ADD COLUMN IF NOT EXISTS "city" text;
ALTER TABLE "luma_events" ADD COLUMN IF NOT EXISTS "track" text;
ALTER TABLE "luma_events" ADD COLUMN IF NOT EXISTS "meeting_url" text;

CREATE INDEX IF NOT EXISTS "luma_events_calendar_id_idx" ON "luma_events" ("calendar_id");

CREATE TABLE IF NOT EXISTS "passport_profiles" (
  "id" text PRIMARY KEY NOT NULL,
  "email" text NOT NULL,
  "handle" text NOT NULL,
  "display_name" text,
  "is_public" boolean DEFAULT false NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "passport_profiles_email_idx" ON "passport_profiles" ("email");
CREATE UNIQUE INDEX IF NOT EXISTS "passport_profiles_handle_idx" ON "passport_profiles" ("handle");

CREATE TABLE IF NOT EXISTS "passport_magic_links" (
  "id" text PRIMARY KEY NOT NULL,
  "email" text NOT NULL,
  "token_hash" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "passport_magic_links_token_hash_idx" ON "passport_magic_links" ("token_hash");
CREATE INDEX IF NOT EXISTS "passport_magic_links_email_idx" ON "passport_magic_links" ("email");
CREATE INDEX IF NOT EXISTS "passport_magic_links_expires_at_idx" ON "passport_magic_links" ("expires_at");

CREATE TABLE IF NOT EXISTS "passport_sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "profile_id" text NOT NULL REFERENCES "passport_profiles"("id") ON DELETE CASCADE,
  "token_hash" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "passport_sessions_token_hash_idx" ON "passport_sessions" ("token_hash");
CREATE INDEX IF NOT EXISTS "passport_sessions_profile_id_idx" ON "passport_sessions" ("profile_id");
CREATE INDEX IF NOT EXISTS "passport_sessions_expires_at_idx" ON "passport_sessions" ("expires_at");
