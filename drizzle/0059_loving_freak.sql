DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_all_trailing_returns" CASCADE;--> statement-breakpoint
CREATE MATERIALIZED VIEW "portfolio"."mv_all_trailing_returns" AS (
WITH all_navs AS (
         SELECT 'mf'::text AS source,
            scheme_nav_history.scheme_code,
            scheme_nav_history.nav,
            scheme_nav_history.date,
            scheme_nav_history.id
           FROM portfolio.scheme_nav_history
          WHERE scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'zerodha'::text AS source,
            zerodha_scheme_nav_history.scheme_code,
            zerodha_scheme_nav_history.nav,
            zerodha_scheme_nav_history.date,
            zerodha_scheme_nav_history.id
           FROM portfolio.zerodha_scheme_nav_history
          WHERE zerodha_scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'msfl'::text AS source,
            msfl_scheme_nav_history.scheme_code,
            msfl_scheme_nav_history.nav,
            msfl_scheme_nav_history.date,
            msfl_scheme_nav_history.id
           FROM portfolio.msfl_scheme_nav_history
          WHERE msfl_scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'benchmark'::text AS source,
            benchmark_nav_history.benchmark_code AS scheme_code,
            benchmark_nav_history.nav,
            benchmark_nav_history.date,
            benchmark_nav_history.id
           FROM portfolio.benchmark_nav_history
          WHERE benchmark_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'watchlist'::text AS source,
            watchlist_scheme_nav_history.scheme_code,
            watchlist_scheme_nav_history.nav,
            watchlist_scheme_nav_history.date,
            watchlist_scheme_nav_history.id
           FROM portfolio.watchlist_scheme_nav_history
          WHERE watchlist_scheme_nav_history.nav > 0::double precision
        ), parsed AS (
         SELECT all_navs.source,
            all_navs.scheme_code,
            all_navs.nav,
                CASE
                    WHEN all_navs.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN all_navs.date::date
                    ELSE to_date(all_navs.date, 'DD-MM-YYYY'::text)
                END AS parsed_date
           FROM all_navs
        ), targets AS (
         SELECT l.source,
            l.scheme_code,
            l.latest_nav,
            l.latest_date,
            l.latest_parsed_date,
            l.first_nav,
            l.first_parsed_date,
            (l.latest_parsed_date - '1 mon'::interval)::date AS d_1m,
            (l.latest_parsed_date - '3 mons'::interval)::date AS d_3m,
            (l.latest_parsed_date - '6 mons'::interval)::date AS d_6m,
            (l.latest_parsed_date - '1 year'::interval)::date AS d_1y,
            (l.latest_parsed_date - '3 years'::interval)::date AS d_3y,
            (l.latest_parsed_date - '5 years'::interval)::date AS d_5y
           FROM portfolio.mv_all_latest_nav l
        ), matched_dates AS (
         SELECT p.source,
            p.scheme_code,
            max(p.parsed_date) FILTER (WHERE p.parsed_date <= t.d_1m) AS md_1m,
            max(p.parsed_date) FILTER (WHERE p.parsed_date <= t.d_3m) AS md_3m,
            max(p.parsed_date) FILTER (WHERE p.parsed_date <= t.d_6m) AS md_6m,
            max(p.parsed_date) FILTER (WHERE p.parsed_date <= t.d_1y) AS md_1y,
            max(p.parsed_date) FILTER (WHERE p.parsed_date <= t.d_3y) AS md_3y,
            max(p.parsed_date) FILTER (WHERE p.parsed_date <= t.d_5y) AS md_5y
           FROM parsed p
             JOIN targets t ON t.source = p.source AND t.scheme_code = p.scheme_code
          GROUP BY p.source, p.scheme_code
        ), base AS (
         SELECT t.source,
            t.scheme_code,
            t.latest_nav,
            t.latest_date,
            t.latest_parsed_date,
            t.first_nav,
            t.first_parsed_date,
            max(p.nav) FILTER (WHERE p.parsed_date = m.md_1m) AS nav_1m,
            max(p.nav) FILTER (WHERE p.parsed_date = m.md_3m) AS nav_3m,
            max(p.nav) FILTER (WHERE p.parsed_date = m.md_6m) AS nav_6m,
            max(p.nav) FILTER (WHERE p.parsed_date = m.md_1y) AS nav_1y,
            max(p.nav) FILTER (WHERE p.parsed_date = m.md_3y) AS nav_3y,
            max(p.nav) FILTER (WHERE p.parsed_date = m.md_5y) AS nav_5y
           FROM targets t
             LEFT JOIN matched_dates m ON m.source = t.source AND m.scheme_code = t.scheme_code
             LEFT JOIN parsed p ON p.source = t.source AND p.scheme_code = t.scheme_code AND (p.parsed_date = ANY (ARRAY[m.md_1m, m.md_3m, m.md_6m, m.md_1y, m.md_3y, m.md_5y]))
          GROUP BY t.source, t.scheme_code, t.latest_nav, t.latest_date, t.latest_parsed_date, t.first_nav, t.first_parsed_date
        )
 SELECT source,
    scheme_code,
    latest_nav,
    latest_date,
        CASE
            WHEN nav_1m > 0::double precision THEN round(((latest_nav - nav_1m) / nav_1m * 100::double precision)::numeric, 2)::double precision
            ELSE NULL::double precision
        END AS return_1m,
        CASE
            WHEN nav_3m > 0::double precision THEN round(((latest_nav - nav_3m) / nav_3m * 100::double precision)::numeric, 2)::double precision
            ELSE NULL::double precision
        END AS return_3m,
        CASE
            WHEN nav_6m > 0::double precision THEN round(((latest_nav - nav_6m) / nav_6m * 100::double precision)::numeric, 2)::double precision
            ELSE NULL::double precision
        END AS return_6m,
        CASE
            WHEN nav_1y > 0::double precision THEN round(((latest_nav - nav_1y) / nav_1y * 100::double precision)::numeric, 2)::double precision
            ELSE NULL::double precision
        END AS return_1y,
        CASE
            WHEN nav_3y > 0::double precision THEN round(((power(latest_nav / nav_3y, (1.0 / 3.0)::double precision) - 1::double precision) * 100::double precision)::numeric, 2)::double precision
            ELSE NULL::double precision
        END AS cagr_3y,
        CASE
            WHEN nav_5y > 0::double precision THEN round(((power(latest_nav / nav_5y, (1.0 / 5.0)::double precision) - 1::double precision) * 100::double precision)::numeric, 2)::double precision
            ELSE NULL::double precision
        END AS cagr_5y,
        CASE
            WHEN first_nav > 0::double precision AND (latest_parsed_date - first_parsed_date) >= 365 THEN round(((power(latest_nav / first_nav, (365.25 / NULLIF(latest_parsed_date - first_parsed_date, 0)::numeric)::double precision) - 1::double precision) * 100::double precision)::numeric, 2)::double precision
            WHEN first_nav > 0::double precision THEN round(((latest_nav - first_nav) / first_nav * 100::double precision)::numeric, 2)::double precision
            ELSE NULL::double precision
        END AS cagr_si
   FROM base
  );--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_trailing_returns_source_code_uq" ON "portfolio"."mv_all_trailing_returns" USING btree ("source","scheme_code");--> statement-breakpoint
CREATE MATERIALIZED VIEW "portfolio"."mv_all_holdings_metrics" AS (
 WITH wb_calc AS (
         SELECT 'watchlist'::text AS source,
            0 AS report_id,
            'wl:'::text || ws.id::text AS holding_key,
            NULL::integer AS member_id,
            ws.id AS scheme_id,
            ws.scheme_code,
            NULL::text AS folio_no,
            COALESCE(ws.instrument_type, ws.scheme_type, 'mutual_fund'::text) AS holding_type,
            COALESCE(ws.benchmark_code, '120716'::text) AS benchmark_code,
            COALESCE(tr.latest_date, ''::text) AS as_of_date,
            0::double precision AS invested_value,
            0::double precision AS current_value,
            0::double precision AS gain,
            COALESCE(tr.return_1y, 0::double precision) AS absolute_return,
            COALESCE(ln.total_points, 0) AS holding_days,
            COALESCE(tr.cagr_si, 0::double precision) AS annualised_cagr,
            COALESCE(tr.cagr_si, 0::double precision) AS portfolio_xirr,
            btr.cagr_si AS benchmark_cagr,
            btr.cagr_si AS benchmark_xirr,
            COALESCE(tr.latest_nav, 0::double precision) AS current_nav
           FROM portfolio.watchlist_schemes ws
             LEFT JOIN portfolio.mv_all_trailing_returns tr ON tr.source = 'watchlist'::text AND tr.scheme_code = ws.scheme_code
             LEFT JOIN portfolio.mv_all_latest_nav ln ON ln.source = 'watchlist'::text AND ln.scheme_code = ws.scheme_code
             LEFT JOIN portfolio.mv_all_trailing_returns btr ON btr.source = 'benchmark'::text AND btr.scheme_code = COALESCE(ws.benchmark_code, '120716'::text)
        UNION ALL
         SELECT 'benchmark'::text AS source,
            0 AS report_id,
            'bm:'::text || bm.benchmark_code AS holding_key,
            NULL::integer AS member_id,
            NULL::integer AS scheme_id,
            bm.benchmark_code AS scheme_code,
            NULL::text AS folio_no,
            'benchmark'::text AS holding_type,
            bm.benchmark_code,
            COALESCE(tr.latest_date, ''::text) AS as_of_date,
            0::double precision AS invested_value,
            0::double precision AS current_value,
            0::double precision AS gain,
            COALESCE(tr.return_1y, 0::double precision) AS absolute_return,
            COALESCE(ln.total_points, 0) AS holding_days,
            COALESCE(tr.cagr_si, 0::double precision) AS annualised_cagr,
            COALESCE(tr.cagr_si, 0::double precision) AS portfolio_xirr,
            tr.cagr_si AS benchmark_cagr,
            tr.cagr_si AS benchmark_xirr,
            COALESCE(tr.latest_nav, 0::double precision) AS current_nav
           FROM portfolio.benchmark_nav_cache_meta bm
             LEFT JOIN portfolio.mv_all_trailing_returns tr ON tr.source = 'benchmark'::text AND tr.scheme_code = bm.benchmark_code
             LEFT JOIN portfolio.mv_all_latest_nav ln ON ln.source = 'benchmark'::text AND ln.scheme_code = bm.benchmark_code
        )
 SELECT mv_mf_holdings_metrics.source,
    mv_mf_holdings_metrics.report_id,
    mv_mf_holdings_metrics.holding_key,
    mv_mf_holdings_metrics.member_id,
    mv_mf_holdings_metrics.scheme_id,
    mv_mf_holdings_metrics.scheme_code,
    mv_mf_holdings_metrics.folio_no,
    mv_mf_holdings_metrics.holding_type,
    mv_mf_holdings_metrics.benchmark_code,
    mv_mf_holdings_metrics.as_of_date,
    mv_mf_holdings_metrics.invested_value,
    mv_mf_holdings_metrics.current_value,
    mv_mf_holdings_metrics.gain,
    mv_mf_holdings_metrics.absolute_return,
    mv_mf_holdings_metrics.holding_days,
    mv_mf_holdings_metrics.annualised_cagr,
    mv_mf_holdings_metrics.portfolio_xirr,
    mv_mf_holdings_metrics.benchmark_cagr,
    mv_mf_holdings_metrics.benchmark_xirr,
    mv_mf_holdings_metrics.alpha,
    mv_mf_holdings_metrics.current_nav
   FROM portfolio.mv_mf_holdings_metrics
UNION ALL
 SELECT mv_zerodha_holdings_metrics.source,
    mv_zerodha_holdings_metrics.report_id,
    mv_zerodha_holdings_metrics.holding_key,
    mv_zerodha_holdings_metrics.member_id,
    mv_zerodha_holdings_metrics.scheme_id,
    mv_zerodha_holdings_metrics.scheme_code,
    mv_zerodha_holdings_metrics.folio_no,
    mv_zerodha_holdings_metrics.holding_type,
    mv_zerodha_holdings_metrics.benchmark_code,
    mv_zerodha_holdings_metrics.as_of_date,
    mv_zerodha_holdings_metrics.invested_value,
    mv_zerodha_holdings_metrics.current_value,
    mv_zerodha_holdings_metrics.gain,
    mv_zerodha_holdings_metrics.absolute_return,
    mv_zerodha_holdings_metrics.holding_days,
    mv_zerodha_holdings_metrics.annualised_cagr,
    mv_zerodha_holdings_metrics.portfolio_xirr,
    mv_zerodha_holdings_metrics.benchmark_cagr,
    mv_zerodha_holdings_metrics.benchmark_xirr,
    mv_zerodha_holdings_metrics.alpha,
    mv_zerodha_holdings_metrics.current_nav
   FROM portfolio.mv_zerodha_holdings_metrics
UNION ALL
 SELECT mv_msfl_holdings_metrics.source,
    mv_msfl_holdings_metrics.report_id,
    mv_msfl_holdings_metrics.holding_key,
    mv_msfl_holdings_metrics.member_id,
    mv_msfl_holdings_metrics.scheme_id,
    mv_msfl_holdings_metrics.scheme_code,
    mv_msfl_holdings_metrics.folio_no,
    mv_msfl_holdings_metrics.holding_type,
    mv_msfl_holdings_metrics.benchmark_code,
    mv_msfl_holdings_metrics.as_of_date,
    mv_msfl_holdings_metrics.invested_value,
    mv_msfl_holdings_metrics.current_value,
    mv_msfl_holdings_metrics.gain,
    mv_msfl_holdings_metrics.absolute_return,
    mv_msfl_holdings_metrics.holding_days,
    mv_msfl_holdings_metrics.annualised_cagr,
    mv_msfl_holdings_metrics.portfolio_xirr,
    mv_msfl_holdings_metrics.benchmark_cagr,
    mv_msfl_holdings_metrics.benchmark_xirr,
    mv_msfl_holdings_metrics.alpha,
    mv_msfl_holdings_metrics.current_nav
   FROM portfolio.mv_msfl_holdings_metrics
UNION ALL
 SELECT wb.source,
    wb.report_id,
    wb.holding_key,
    wb.member_id,
    wb.scheme_id,
    wb.scheme_code,
    wb.folio_no,
    wb.holding_type,
    wb.benchmark_code,
    wb.as_of_date,
    round(wb.invested_value::numeric, 2)::double precision AS invested_value,
    round(wb.current_value::numeric, 2)::double precision AS current_value,
    round(wb.gain::numeric, 2)::double precision AS gain,
    round(wb.absolute_return::numeric, 2)::double precision AS absolute_return,
    wb.holding_days,
    wb.annualised_cagr,
    wb.portfolio_xirr,
    wb.benchmark_cagr,
    wb.benchmark_xirr,
    round((wb.portfolio_xirr - COALESCE(wb.benchmark_xirr, wb.portfolio_xirr))::numeric, 2)::double precision AS alpha,
    wb.current_nav
   FROM wb_calc wb
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_holdings_metrics_uq" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source","report_id","holding_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_holdings_metrics_scheme_idx" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source","scheme_code","report_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_holdings_metrics_source_report_idx" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source","report_id");--> statement-breakpoint
CREATE MATERIALIZED VIEW "portfolio"."mv_all_switch_advisor" AS (
 WITH scheme_agg AS (
         SELECT hm.source,
            hm.report_id,
            hm.scheme_id,
            max(hm.scheme_code) AS scheme_code,
            sum(hm.invested_value) AS invested_value,
            sum(hm.current_value) AS current_value,
            round(sum(hm.holding_days::double precision * hm.invested_value) / NULLIF(sum(hm.invested_value), 0::double precision))::integer AS holding_days,
            round((sum(hm.portfolio_xirr * hm.current_value) / NULLIF(sum(hm.current_value), 0::double precision))::numeric, 2)::double precision AS portfolio_xirr,
            round((sum(COALESCE(hm.benchmark_xirr, 0::double precision) * hm.current_value) / NULLIF(sum(hm.current_value), 0::double precision))::numeric, 2)::double precision AS benchmark_xirr,
            round((sum(hm.alpha * hm.current_value) / NULLIF(sum(hm.current_value), 0::double precision))::numeric, 2)::double precision AS alpha
           FROM portfolio.mv_all_holdings_metrics hm
          WHERE (hm.source = ANY (ARRAY['mf'::text, 'zerodha'::text])) AND hm.scheme_id IS NOT NULL AND hm.current_value > 0::double precision
          GROUP BY hm.source, hm.report_id, hm.scheme_id
        ), with_meta AS (
         SELECT sa.source,
            sa.report_id,
            sa.scheme_id,
            sa.scheme_code,
            sa.invested_value,
            sa.current_value,
            sa.holding_days,
            sa.portfolio_xirr,
            sa.benchmark_xirr,
            sa.alpha,
                CASE
                    WHEN sa.source = 'mf'::text THEN COALESCE(s.name, ''::text)
                    ELSE COALESCE(zs.name, ''::text)
                END AS scheme_name,
                CASE
                    WHEN sa.source = 'mf'::text THEN COALESCE(s.category, 'Unclassified'::text)
                    ELSE COALESCE(zs.category, 'Unclassified'::text)
                END AS category,
            tr.return_1y,
            tr.cagr_3y,
            tr.cagr_5y
           FROM scheme_agg sa
             LEFT JOIN portfolio.schemes s ON sa.source = 'mf'::text AND s.id = sa.scheme_id
             LEFT JOIN portfolio.zerodha_schemes zs ON sa.source = 'zerodha'::text AND zs.id = sa.scheme_id
             LEFT JOIN portfolio.mv_all_trailing_returns tr ON tr.source = sa.source AND tr.scheme_code = sa.scheme_code
        ), peer_pool AS (
         SELECT s.category,
            s.scheme_code_api AS peer_code,
            s.name AS peer_name,
            COALESCE(tr.cagr_3y, tr.return_1y) AS peer_score,
            row_number() OVER (PARTITION BY s.category ORDER BY (COALESCE(tr.cagr_3y, tr.return_1y)) DESC NULLS LAST) AS rn
           FROM portfolio.schemes s
             JOIN portfolio.mv_all_trailing_returns tr ON tr.source = 'mf'::text AND tr.scheme_code = s.scheme_code_api
          WHERE s.scheme_code_api IS NOT NULL AND COALESCE(tr.cagr_3y, tr.return_1y) IS NOT NULL
        )
 SELECT wm.source,
    wm.report_id,
    wm.scheme_id,
    wm.scheme_code,
    wm.scheme_name,
    wm.category,
    round(wm.invested_value::numeric, 2)::double precision AS invested_value,
    round(wm.current_value::numeric, 2)::double precision AS current_value,
    COALESCE(wm.holding_days, 0) AS holding_days,
        CASE
            WHEN COALESCE(wm.holding_days, 0) >= 1095 THEN 'chronic'::text
            WHEN COALESCE(wm.holding_days, 0) >= 365 THEN 'medium'::text
            ELSE 'recent'::text
        END AS tenure_bucket,
    wm.portfolio_xirr,
    wm.benchmark_xirr,
    wm.alpha,
    wm.return_1y,
    wm.cagr_3y,
    wm.cagr_5y,
    pp.peer_code AS top_peer_code,
    pp.peer_name AS top_peer_name,
    pp.peer_score AS top_peer_cagr
   FROM with_meta wm
     LEFT JOIN peer_pool pp ON pp.category = wm.category AND pp.rn = 1
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_switch_advisor_uq" ON "portfolio"."mv_all_switch_advisor" USING btree ("source","report_id","scheme_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_switch_advisor_sort_idx" ON "portfolio"."mv_all_switch_advisor" USING btree ("source","report_id","current_value" DESC);