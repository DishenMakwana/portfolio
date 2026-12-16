CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_portfolio_summary" AS (
WITH mf_hold_agg AS (
         SELECT r.id AS report_id,
            r.as_of_date,
                CASE
                    WHEN r.as_of_date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN r.as_of_date::date
                    ELSE to_date(r.as_of_date, 'DD-MM-YYYY'::text)
                END AS as_of_parsed,
            COALESCE(hs.member_id, 0) AS member_id,
            count(*)::integer AS active_count,
            sum(hs.purchase_value) AS invested_value,
            sum(hs.current_value) AS current_value,
            sum(hs.gain) AS gain,
            sum(hs.holding_days::double precision * hs.purchase_value) AS weighted_days_num
           FROM portfolio.holdings_snapshot hs
             JOIN portfolio.reports r ON r.id = hs.report_id
          WHERE hs.current_value > 0::double precision
          GROUP BY r.id, r.as_of_date, hs.member_id
        ), mf_hold_all AS (
         SELECT mf_hold_agg.report_id,
            mf_hold_agg.as_of_date,
            mf_hold_agg.as_of_parsed,
            0 AS member_id,
            sum(mf_hold_agg.active_count)::integer AS active_count,
            sum(mf_hold_agg.invested_value) AS invested_value,
            sum(mf_hold_agg.current_value) AS current_value,
            sum(mf_hold_agg.gain) AS gain,
            sum(mf_hold_agg.weighted_days_num) AS weighted_days_num
           FROM mf_hold_agg
          GROUP BY mf_hold_agg.report_id, mf_hold_agg.as_of_date, mf_hold_agg.as_of_parsed
        UNION ALL
         SELECT mf_hold_agg.report_id,
            mf_hold_agg.as_of_date,
            mf_hold_agg.as_of_parsed,
            mf_hold_agg.member_id,
            mf_hold_agg.active_count,
            mf_hold_agg.invested_value,
            mf_hold_agg.current_value,
            mf_hold_agg.gain,
            mf_hold_agg.weighted_days_num
           FROM mf_hold_agg
          WHERE mf_hold_agg.member_id > 0
        ), mf_tx_cf AS (
         SELECT COALESCE(t.member_id, 0) AS member_id,
                CASE
                    WHEN (upper(COALESCE(t.type, ''::text)) = ANY (ARRAY['BUY'::text, 'PURCHASE'::text, 'SIP'::text, 'SWITCH IN'::text, 'SWITCH_IN'::text, 'ADD'::text, 'ADDITIONAL PURCHASE'::text, 'DIVIDEND REINVEST'::text])) OR upper(COALESCE(t.transaction_type, ''::text)) ~ '(PURCHASE|SIP|SWITCH IN|BUY|REINVEST|ALLOT)'::text THEN - abs(t.amount + COALESCE(t.stamp_duty, 0::double precision))
                    ELSE abs(t.amount - COALESCE(t.stamp_duty, 0::double precision))
                END AS cf_amount,
                CASE
                    WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN t.date::date
                    ELSE to_date(t.date, 'DD-MM-YYYY'::text)
                END AS cf_date
           FROM portfolio.transactions t
          WHERE upper(COALESCE(t.transaction_type, t.type, ''::text)) !~~ 'STP%'::text AND upper(COALESCE(t.transaction_type, t.type, ''::text)) !~~ 'SYSTEMATIC TRANSFER%'::text
        ), mf_bench_dates AS (
         SELECT DISTINCT mf_tx_cf.cf_date AS target_date
           FROM mf_tx_cf
        UNION
         SELECT DISTINCT mf_hold_all.as_of_parsed AS target_date
           FROM mf_hold_all
        ), mf_bench_lookup AS (
         SELECT DISTINCT ON (d.target_date) d.target_date,
            b.nav
           FROM mf_bench_dates d
             JOIN portfolio.benchmark_nav_history b ON b.benchmark_code = '120716'::text AND b.nav > 0::double precision AND
                CASE
                    WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                    ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                END <= d.target_date
          ORDER BY d.target_date, (
                CASE
                    WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                    ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                END) DESC
        ), mf_summary AS (
         SELECT 'mf'::text AS source,
            h.report_id,
            h.member_id,
            h.as_of_date,
            h.active_count,
            round(h.invested_value::numeric, 2)::double precision AS invested_value,
            round(h.current_value::numeric, 2)::double precision AS current_value,
            round(h.gain::numeric, 2)::double precision AS gain,
                CASE
                    WHEN h.invested_value > 0::double precision THEN round((h.gain / h.invested_value * 100.0::double precision)::numeric, 2)::double precision
                    ELSE 0::double precision
                END AS abs_return_pct,
                CASE
                    WHEN h.invested_value > 0::double precision THEN round(h.weighted_days_num / h.invested_value)::integer
                    ELSE 0
                END AS weighted_holding_days,
                CASE
                    WHEN h.invested_value > 0::double precision AND h.current_value > 0::double precision AND (h.weighted_days_num / h.invested_value) >= 1::double precision THEN round(
                    CASE
                        WHEN (h.weighted_days_num / h.invested_value) < 30::double precision THEN h.gain / h.invested_value * 100.0::double precision
                        WHEN (h.weighted_days_num / h.invested_value) <= 365::double precision THEN h.gain / h.invested_value * 100.0::double precision * 365.0::double precision / (h.weighted_days_num / h.invested_value)
                        ELSE (power(h.current_value / h.invested_value, 365.25::double precision / (h.weighted_days_num / h.invested_value)) - 1.0::double precision) * 100.0::double precision
                    END::numeric, 2)::double precision
                    ELSE 0::double precision
                END AS derived_cagr,
                CASE
                    WHEN count(tc.cf_date) >= 1 THEN portfolio.calc_xirr(array_agg(tc.cf_amount ORDER BY tc.cf_date) || ARRAY[h.current_value], array_agg(tc.cf_date ORDER BY tc.cf_date) || ARRAY[h.as_of_parsed])
                    ELSE 0::double precision
                END AS portfolio_xirr,
                CASE
                    WHEN count(tc.cf_date) >= 1 AND max(bl_end.nav) > 0::double precision AND sum(
                    CASE
                        WHEN bl_cf.nav > 0::double precision THEN (- tc.cf_amount) / bl_cf.nav
                        ELSE 0::double precision
                    END) > 0::double precision THEN portfolio.calc_xirr(array_agg(tc.cf_amount ORDER BY tc.cf_date) || ARRAY[sum(
                    CASE
                        WHEN bl_cf.nav > 0::double precision THEN (- tc.cf_amount) / bl_cf.nav
                        ELSE 0::double precision
                    END) * max(bl_end.nav)], array_agg(tc.cf_date ORDER BY tc.cf_date) || ARRAY[h.as_of_parsed])
                    ELSE 0::double precision
                END AS benchmark_xirr
           FROM mf_hold_all h
             LEFT JOIN mf_tx_cf tc ON (h.member_id = 0 OR tc.member_id = h.member_id) AND tc.cf_date <= h.as_of_parsed
             LEFT JOIN mf_bench_lookup bl_cf ON bl_cf.target_date = tc.cf_date
             LEFT JOIN mf_bench_lookup bl_end ON bl_end.target_date = h.as_of_parsed
          GROUP BY h.report_id, h.member_id, h.as_of_date, h.as_of_parsed, h.active_count, h.invested_value, h.current_value, h.gain, h.weighted_days_num
        ), z_ms_summary AS (
         SELECT hm.source,
            hm.report_id,
            0 AS member_id,
            max(hm.as_of_date) AS as_of_date,
            count(*)::integer AS active_count,
            round(sum(hm.invested_value)::numeric, 2)::double precision AS invested_value,
            round(sum(hm.current_value)::numeric, 2)::double precision AS current_value,
            round(sum(hm.gain)::numeric, 2)::double precision AS gain,
                CASE
                    WHEN sum(hm.invested_value) > 0::double precision THEN round((sum(hm.gain) / sum(hm.invested_value) * 100.0::double precision)::numeric, 2)::double precision
                    ELSE 0::double precision
                END AS abs_return_pct,
                CASE
                    WHEN sum(hm.invested_value) > 0::double precision THEN round(sum(hm.holding_days::double precision * hm.invested_value) / sum(hm.invested_value))::integer
                    ELSE 0
                END AS weighted_holding_days,
                CASE
                    WHEN sum(hm.current_value) > 0::double precision THEN round((sum(hm.annualised_cagr * hm.current_value) / sum(hm.current_value))::numeric, 2)::double precision
                    ELSE 0::double precision
                END AS derived_cagr,
                CASE
                    WHEN sum(hm.current_value) > 0::double precision THEN round((sum(hm.portfolio_xirr * hm.current_value) / sum(hm.current_value))::numeric, 2)::double precision
                    ELSE 0::double precision
                END AS portfolio_xirr,
                CASE
                    WHEN sum(
                    CASE
                        WHEN hm.benchmark_xirr IS NOT NULL THEN hm.current_value
                        ELSE 0::double precision
                    END) > 0::double precision THEN round((sum(COALESCE(hm.benchmark_xirr, 0::double precision) * hm.current_value) / sum(
                    CASE
                        WHEN hm.benchmark_xirr IS NOT NULL THEN hm.current_value
                        ELSE 0::double precision
                    END))::numeric, 2)::double precision
                    ELSE 0::double precision
                END AS benchmark_xirr
           FROM portfolio.mv_all_holdings_metrics hm
          WHERE (hm.source = ANY (ARRAY['zerodha'::text, 'msfl'::text])) AND hm.current_value > 0::double precision
          GROUP BY hm.source, hm.report_id
        )
 SELECT source,
    report_id,
    member_id,
    as_of_date,
    active_count,
    invested_value,
    current_value,
    gain,
    abs_return_pct,
    weighted_holding_days,
    derived_cagr,
    portfolio_xirr,
    benchmark_xirr,
    round((portfolio_xirr - benchmark_xirr)::numeric, 2)::double precision AS alpha
   FROM ( SELECT mf_summary.source,
            mf_summary.report_id,
            mf_summary.member_id,
            mf_summary.as_of_date,
            mf_summary.active_count,
            mf_summary.invested_value,
            mf_summary.current_value,
            mf_summary.gain,
            mf_summary.abs_return_pct,
            mf_summary.weighted_holding_days,
            mf_summary.derived_cagr,
            mf_summary.portfolio_xirr,
            mf_summary.benchmark_xirr
           FROM mf_summary
        UNION ALL
         SELECT z_ms_summary.source,
            z_ms_summary.report_id,
            z_ms_summary.member_id,
            z_ms_summary.as_of_date,
            z_ms_summary.active_count,
            z_ms_summary.invested_value,
            z_ms_summary.current_value,
            z_ms_summary.gain,
            z_ms_summary.abs_return_pct,
            z_ms_summary.weighted_holding_days,
            z_ms_summary.derived_cagr,
            z_ms_summary.portfolio_xirr,
            z_ms_summary.benchmark_xirr
           FROM z_ms_summary) s
  );--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_portfolio_summary_uq" ON "portfolio"."mv_all_portfolio_summary" USING btree ("source", "report_id", "member_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_portfolio_summary_timeline_idx" ON "portfolio"."mv_all_portfolio_summary" USING btree ("source", "member_id", "report_id");--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_portfolio_risk_metrics" AS (
WITH joined AS (
         SELECT hm.source,
            hm.report_id,
            hm.holding_type,
            hm.current_value,
            hm.annualised_cagr,
            ar.mean,
            ar.std_dev,
            ar.beta,
            ar.alpha,
            ar.sharpe,
            ar.sortino
           FROM portfolio.mv_all_holdings_metrics hm
             JOIN portfolio.mv_all_advanced_ratios ar ON ar.source = hm.source AND ar.scheme_code = hm.scheme_code
          WHERE (hm.source = ANY (ARRAY['mf'::text, 'zerodha'::text, 'msfl'::text])) AND hm.current_value > 0::double precision
        ), segmented AS (
         SELECT joined.source,
            joined.report_id,
            'all'::text AS segment,
            joined.current_value,
            joined.annualised_cagr,
            joined.mean,
            joined.std_dev,
            joined.beta,
            joined.alpha,
            joined.sharpe,
            joined.sortino
           FROM joined
        UNION ALL
         SELECT joined.source,
            joined.report_id,
                CASE
                    WHEN joined.holding_type = ANY (ARRAY['stock'::text, 'equity'::text]) THEN 'stock'::text
                    ELSE 'mutual_fund'::text
                END AS segment,
            joined.current_value,
            joined.annualised_cagr,
            joined.mean,
            joined.std_dev,
            joined.beta,
            joined.alpha,
            joined.sharpe,
            joined.sortino
           FROM joined
        )
 SELECT source,
    report_id,
    segment,
    count(*)::integer AS instrument_count,
    round(sum(current_value)::numeric, 2)::double precision AS total_value,
    round((sum(mean * current_value) / NULLIF(sum(current_value), 0::double precision))::numeric, 2)::double precision AS mean,
    round((sum(std_dev * current_value) / NULLIF(sum(current_value), 0::double precision))::numeric, 2)::double precision AS std_dev,
    round((sum(beta * current_value) / NULLIF(sum(current_value), 0::double precision))::numeric, 2)::double precision AS beta,
    round((sum(alpha * current_value) / NULLIF(sum(current_value), 0::double precision))::numeric, 2)::double precision AS alpha,
    round((sum(sharpe * current_value) / NULLIF(sum(current_value), 0::double precision))::numeric, 2)::double precision AS sharpe,
    round((sum(sortino * current_value) / NULLIF(sum(current_value), 0::double precision))::numeric, 2)::double precision AS sortino,
    round((sum(annualised_cagr * current_value) / NULLIF(sum(current_value), 0::double precision))::numeric, 2)::double precision AS weighted_cagr
   FROM segmented
  GROUP BY source, report_id, segment
  );--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_portfolio_risk_metrics_uq" ON "portfolio"."mv_all_portfolio_risk_metrics" USING btree ("source", "report_id", "segment");--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_nifty_trajectory" AS (
WITH pts AS (
         SELECT ps.source,
            ps.report_id,
            ps.as_of_date,
                CASE
                    WHEN ps.as_of_date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN ps.as_of_date::date
                    ELSE to_date(ps.as_of_date, 'DD-MM-YYYY'::text)
                END AS point_date,
            ps.invested_value,
            ps.current_value AS portfolio_value,
            ps.abs_return_pct AS portfolio_return_pct
           FROM portfolio.mv_all_portfolio_summary ps
          WHERE ps.member_id = 0 AND ps.invested_value > 0::double precision
        ), with_nifty AS (
         SELECT DISTINCT ON (p.source, p.point_date) p.source,
            p.report_id,
            p.point_date,
            p.invested_value,
            p.portfolio_value,
            p.portfolio_return_pct,
            b.nav AS nifty_nav
           FROM pts p
             LEFT JOIN portfolio.benchmark_nav_history b ON b.benchmark_code = '120716'::text AND b.nav > 0::double precision AND
                CASE
                    WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                    ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                END <= p.point_date
          ORDER BY p.source, p.point_date, (
                CASE
                    WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                    ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                END) DESC
        ), with_base AS (
         SELECT wn.source,
            wn.report_id,
            wn.point_date,
            wn.invested_value,
            wn.portfolio_value,
            wn.portfolio_return_pct,
            wn.nifty_nav,
            first_value(wn.nifty_nav) OVER (PARTITION BY wn.source ORDER BY wn.point_date) AS base_nifty_nav
           FROM with_nifty wn
        )
 SELECT source,
    report_id,
    point_date::text AS point_date,
    invested_value,
    portfolio_value,
    COALESCE(nifty_nav, 0::double precision) AS nifty_nav,
    portfolio_return_pct,
        CASE
            WHEN base_nifty_nav > 0::double precision AND nifty_nav > 0::double precision THEN round(((nifty_nav - base_nifty_nav) / base_nifty_nav * 100.0::double precision)::numeric, 2)::double precision
            ELSE 0::double precision
        END AS nifty_return_pct,
        CASE
            WHEN base_nifty_nav > 0::double precision AND nifty_nav > 0::double precision THEN round((portfolio_return_pct - (nifty_nav - base_nifty_nav) / base_nifty_nav * 100.0::double precision)::numeric, 2)::double precision
            ELSE portfolio_return_pct
        END AS alpha_spread_pct
   FROM with_base
  );--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_nifty_trajectory_uq" ON "portfolio"."mv_all_nifty_trajectory" USING btree ("source", "point_date");--> statement-breakpoint
ANALYZE "portfolio"."mv_all_portfolio_summary";--> statement-breakpoint
ANALYZE "portfolio"."mv_all_portfolio_risk_metrics";--> statement-breakpoint
ANALYZE "portfolio"."mv_all_nifty_trajectory";
