DROP INDEX "portfolio"."benchmark_nav_history_benchmark_code_idx";--> statement-breakpoint
DROP INDEX "portfolio"."msfl_scheme_nav_history_scheme_code_idx";--> statement-breakpoint
DROP INDEX "portfolio"."scheme_nav_history_scheme_code_idx";--> statement-breakpoint
DROP INDEX "portfolio"."transactions_member_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."transactions_scheme_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."transactions_date_idx";--> statement-breakpoint
DROP INDEX "portfolio"."transactions_folio_no_idx";--> statement-breakpoint
DROP INDEX "portfolio"."transactions_scheme_date_idx";--> statement-breakpoint
DROP INDEX "portfolio"."watchlist_scheme_nav_history_code_idx";--> statement-breakpoint
DROP INDEX "portfolio"."zerodha_scheme_nav_history_scheme_code_idx";--> statement-breakpoint
CREATE INDEX "holdings_snapshot_active_report_scheme_idx" ON "portfolio"."holdings_snapshot" USING btree ("report_id","scheme_id") WHERE "portfolio"."holdings_snapshot"."current_value" > 0;--> statement-breakpoint
CREATE INDEX "schemes_unmapped_idx" ON "portfolio"."schemes" USING btree ("id") WHERE "portfolio"."schemes"."scheme_code_api" IS NULL;--> statement-breakpoint
CREATE INDEX "zerodha_schemes_unmapped_idx" ON "portfolio"."zerodha_schemes" USING btree ("id") WHERE "portfolio"."zerodha_schemes"."scheme_code_api" IS NULL;