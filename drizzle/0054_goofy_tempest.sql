CREATE TABLE "portfolio"."queue_execution_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"queue_type" text NOT NULL,
	"job_name" text NOT NULL,
	"trigger_source" text NOT NULL,
	"status" text NOT NULL,
	"enqueued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"duration_ms" integer,
	"error" text
);
--> statement-breakpoint
CREATE INDEX "queue_execution_logs_type_enqueued_idx" ON "portfolio"."queue_execution_logs" USING btree ("queue_type","enqueued_at","id");