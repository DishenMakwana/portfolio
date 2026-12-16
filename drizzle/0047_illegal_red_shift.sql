DROP INDEX "portfolio"."analysis_links_category_idx";--> statement-breakpoint
DROP INDEX "portfolio"."analysis_links_created_at_idx";--> statement-breakpoint
DROP INDEX "portfolio"."bank_deposits_date_idx";--> statement-breakpoint
DROP INDEX "portfolio"."bank_deposits_fy_date_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."bank_deposits_fy_account_month_idx";--> statement-breakpoint
DROP INDEX "portfolio"."benchmark_category_ratios_source_idx";--> statement-breakpoint
DROP INDEX "portfolio"."bullion_history_date_idx";--> statement-breakpoint
DROP INDEX "portfolio"."deposit_limit_account_idx";--> statement-breakpoint
DROP INDEX "portfolio"."deposit_annual_person_idx";--> statement-breakpoint
DROP INDEX "portfolio"."deposit_account_active_person_idx";--> statement-breakpoint
DROP INDEX "portfolio"."family_members_pan_idx";--> statement-breakpoint
DROP INDEX "portfolio"."holdings_snapshot_report_scheme_idx";--> statement-breakpoint
DROP INDEX "portfolio"."ipo_records_broker_idx";--> statement-breakpoint
DROP INDEX "portfolio"."ipo_records_member_idx";--> statement-breakpoint
DROP INDEX "portfolio"."ipo_records_name_idx";--> statement-breakpoint
DROP INDEX "portfolio"."ipo_records_profit_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."ipo_records_status_profit_idx";--> statement-breakpoint
DROP INDEX "portfolio"."ipo_records_member_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."msfl_holdings_trading_status_idx";--> statement-breakpoint
DROP INDEX "portfolio"."msfl_schemes_normalized_name_idx";--> statement-breakpoint
DROP INDEX "portfolio"."schemes_normalized_name_idx";--> statement-breakpoint
DROP INDEX "portfolio"."schemes_category_idx";--> statement-breakpoint
DROP INDEX "portfolio"."schemes_unmapped_idx";--> statement-breakpoint
DROP INDEX "portfolio"."sip_mandates_member_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."sip_mandates_scheme_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."sip_transactions_sip_mandate_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."stock_fundamentals_search_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."transactions_type_idx";--> statement-breakpoint
DROP INDEX "portfolio"."unlisted_instruments_isin_idx";--> statement-breakpoint
DROP INDEX "portfolio"."watchlist_scheme_nav_history_date_idx";--> statement-breakpoint
DROP INDEX "portfolio"."watchlist_schemes_category_idx";--> statement-breakpoint
DROP INDEX "portfolio"."watchlist_schemes_instrument_type_idx";--> statement-breakpoint
DROP INDEX "portfolio"."zerodha_reports_client_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."zerodha_reports_member_id_idx";--> statement-breakpoint
DROP INDEX "portfolio"."zerodha_schemes_normalized_name_idx";--> statement-breakpoint
DROP INDEX "portfolio"."zerodha_schemes_unmapped_idx";--> statement-breakpoint
DROP INDEX "portfolio"."zerodha_transactions_asset_type_idx";--> statement-breakpoint
CREATE INDEX "holdings_snapshot_timeline_covering_idx" ON "portfolio"."holdings_snapshot" USING btree ("report_id","balance_units","purchase_value","current_value","holding_days");--> statement-breakpoint
CREATE INDEX "transactions_member_scheme_date_id_idx" ON "portfolio"."transactions" USING btree ("member_id","scheme_id","date","id");--> statement-breakpoint
CREATE INDEX "zerodha_holdings_active_report_scheme_idx" ON "portfolio"."zerodha_holdings" USING btree ("report_id","scheme_id") WHERE "portfolio"."zerodha_holdings"."quantity" > 0;--> statement-breakpoint
CREATE INDEX "zerodha_transactions_member_scheme_date_idx" ON "portfolio"."zerodha_transactions" USING btree ("member_id","scheme_id","date");