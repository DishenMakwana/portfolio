CREATE TABLE "portfolio"."mv_refresh_metadata" (
	"view_name" text PRIMARY KEY NOT NULL,
	"last_refreshed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_duration_ms" integer DEFAULT 0 NOT NULL,
	"row_count" integer DEFAULT 0 NOT NULL,
	"trigger_source" text NOT NULL,
	"status" text DEFAULT 'success' NOT NULL,
	"error_message" text
);
