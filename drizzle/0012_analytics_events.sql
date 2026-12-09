CREATE TABLE IF NOT EXISTS "analytics_events" (
  "id" text PRIMARY KEY NOT NULL,
  "type" text NOT NULL,
  "path" text NOT NULL,
  "label" text,
  "target" text,
  "referrer_host" text,
  "visitor_hash" text NOT NULL,
  "session_id" text NOT NULL,
  "device_type" text DEFAULT 'desktop' NOT NULL,
  "country" text,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "analytics_events_created_at_idx" ON "analytics_events" ("created_at");
CREATE INDEX IF NOT EXISTS "analytics_events_type_created_at_idx" ON "analytics_events" ("type", "created_at");
