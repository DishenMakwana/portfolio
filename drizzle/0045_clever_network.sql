CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_52w_range" AS (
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
            all_navs.date,
            all_navs.id,
                CASE
                    WHEN all_navs.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN all_navs.date::date
                    ELSE to_date(all_navs.date, 'DD-MM-YYYY'::text)
                END AS parsed_date
           FROM all_navs
        ), tagged AS (
         SELECT parsed.source,
            parsed.scheme_code,
            parsed.nav,
            parsed.date,
            parsed.id,
            parsed.parsed_date,
            parsed.parsed_date >= (CURRENT_DATE - '364 days'::interval) AS in_52w
           FROM parsed
        ), high_52w AS (
         SELECT DISTINCT ON (tagged.source, tagged.scheme_code) tagged.source,
            tagged.scheme_code,
            tagged.nav AS high_52w_nav,
            tagged.date AS high_52w_date
           FROM tagged
          WHERE tagged.in_52w
          ORDER BY tagged.source, tagged.scheme_code, tagged.nav DESC, tagged.id DESC
        ), low_52w AS (
         SELECT DISTINCT ON (tagged.source, tagged.scheme_code) tagged.source,
            tagged.scheme_code,
            tagged.nav AS low_52w_nav,
            tagged.date AS low_52w_date
           FROM tagged
          WHERE tagged.in_52w
          ORDER BY tagged.source, tagged.scheme_code, tagged.nav, tagged.id DESC
        ), all_time_high AS (
         SELECT DISTINCT ON (tagged.source, tagged.scheme_code) tagged.source,
            tagged.scheme_code,
            tagged.nav AS ath_nav,
            tagged.date AS ath_date
           FROM tagged
          ORDER BY tagged.source, tagged.scheme_code, tagged.nav DESC, tagged.parsed_date DESC, tagged.id DESC
        )
 SELECT a.source,
    a.scheme_code,
    COALESCE(h.high_52w_nav, a.ath_nav) AS high_52w_nav,
    COALESCE(h.high_52w_date, a.ath_date) AS high_52w_date,
    l.low_52w_nav,
    l.low_52w_date,
    a.ath_nav,
    a.ath_date
   FROM all_time_high a
     LEFT JOIN high_52w h ON a.source = h.source AND a.scheme_code = h.scheme_code
     LEFT JOIN low_52w l ON a.source = l.source AND a.scheme_code = l.scheme_code
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_latest_nav" AS (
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
            all_navs.date,
            all_navs.id,
                CASE
                    WHEN all_navs.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN all_navs.date::date
                    ELSE to_date(all_navs.date, 'DD-MM-YYYY'::text)
                END AS parsed_date
           FROM all_navs
        ), ranked AS (
         SELECT parsed.source,
            parsed.scheme_code,
            parsed.nav,
            parsed.date,
            parsed.parsed_date,
            row_number() OVER (PARTITION BY parsed.source, parsed.scheme_code ORDER BY parsed.parsed_date DESC, parsed.id DESC) AS rn_desc,
            row_number() OVER (PARTITION BY parsed.source, parsed.scheme_code ORDER BY parsed.parsed_date, parsed.id) AS rn_asc,
            count(*) OVER (PARTITION BY parsed.source, parsed.scheme_code) AS total_points
           FROM parsed
        )
 SELECT source,
    scheme_code,
    max(
        CASE
            WHEN rn_desc = 1 THEN nav
            ELSE NULL::double precision
        END) AS latest_nav,
    max(
        CASE
            WHEN rn_desc = 1 THEN date
            ELSE NULL::text
        END) AS latest_date,
    max(
        CASE
            WHEN rn_desc = 1 THEN parsed_date
            ELSE NULL::date
        END) AS latest_parsed_date,
    max(
        CASE
            WHEN rn_desc = 2 THEN nav
            ELSE NULL::double precision
        END) AS prev_nav,
    max(
        CASE
            WHEN rn_desc = 2 THEN date
            ELSE NULL::text
        END) AS prev_date,
    round(
        CASE
            WHEN max(
            CASE
                WHEN rn_desc = 2 THEN nav
                ELSE NULL::double precision
            END) > 0::double precision THEN ((max(
            CASE
                WHEN rn_desc = 1 THEN nav
                ELSE NULL::double precision
            END) - max(
            CASE
                WHEN rn_desc = 2 THEN nav
                ELSE NULL::double precision
            END)) / max(
            CASE
                WHEN rn_desc = 2 THEN nav
                ELSE NULL::double precision
            END) * 100::double precision)::numeric
            ELSE NULL::numeric
        END, 2)::double precision AS one_day_change_pct,
    max(
        CASE
            WHEN rn_asc = 1 THEN nav
            ELSE NULL::double precision
        END) AS first_nav,
    max(
        CASE
            WHEN rn_asc = 1 THEN date
            ELSE NULL::text
        END) AS first_nav_date,
    max(
        CASE
            WHEN rn_asc = 1 THEN parsed_date
            ELSE NULL::date
        END) AS first_parsed_date,
    max(total_points)::integer AS total_points
   FROM ranked
  WHERE rn_desc <= 2 OR rn_asc = 1
  GROUP BY source, scheme_code
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_rolling_summary" AS (
WITH all_navs AS (
         SELECT 'mf'::text AS source,
            scheme_nav_history.scheme_code,
            scheme_nav_history.nav,
            scheme_nav_history.date
           FROM portfolio.scheme_nav_history
          WHERE scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'zerodha'::text AS source,
            zerodha_scheme_nav_history.scheme_code,
            zerodha_scheme_nav_history.nav,
            zerodha_scheme_nav_history.date
           FROM portfolio.zerodha_scheme_nav_history
          WHERE zerodha_scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'msfl'::text AS source,
            msfl_scheme_nav_history.scheme_code,
            msfl_scheme_nav_history.nav,
            msfl_scheme_nav_history.date
           FROM portfolio.msfl_scheme_nav_history
          WHERE msfl_scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'benchmark'::text AS source,
            benchmark_nav_history.benchmark_code AS scheme_code,
            benchmark_nav_history.nav,
            benchmark_nav_history.date
           FROM portfolio.benchmark_nav_history
          WHERE benchmark_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'watchlist'::text AS source,
            watchlist_scheme_nav_history.scheme_code,
            watchlist_scheme_nav_history.nav,
            watchlist_scheme_nav_history.date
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
        ), sliding AS (
         SELECT parsed.source,
            parsed.scheme_code,
            parsed.parsed_date,
            parsed.nav,
            last_value(parsed.nav) OVER (PARTITION BY parsed.source, parsed.scheme_code ORDER BY parsed.parsed_date RANGE BETWEEN '375 days'::interval PRECEDING AND '365 days'::interval PRECEDING) AS nav_1y_ago,
            last_value(parsed.nav) OVER (PARTITION BY parsed.source, parsed.scheme_code ORDER BY parsed.parsed_date RANGE BETWEEN '1105 days'::interval PRECEDING AND '1095 days'::interval PRECEDING) AS nav_3y_ago,
            last_value(parsed.nav) OVER (PARTITION BY parsed.source, parsed.scheme_code ORDER BY parsed.parsed_date RANGE BETWEEN '1835 days'::interval PRECEDING AND '1825 days'::interval PRECEDING) AS nav_5y_ago
           FROM parsed
        ), windows AS (
         SELECT sliding.source,
            sliding.scheme_code,
            '1y'::text AS horizon,
            (power(sliding.nav / NULLIF(sliding.nav_1y_ago, 0::double precision), 1.0::double precision) - 1.0::double precision) * 100.0::double precision AS rolling_cagr
           FROM sliding
          WHERE EXTRACT(dow FROM sliding.parsed_date) = 5::numeric AND sliding.nav_1y_ago > 0::double precision
        UNION ALL
         SELECT sliding.source,
            sliding.scheme_code,
            '3y'::text AS horizon,
            (power(sliding.nav / NULLIF(sliding.nav_3y_ago, 0::double precision), (1.0 / 3.0)::double precision) - 1.0::double precision) * 100.0::double precision AS rolling_cagr
           FROM sliding
          WHERE EXTRACT(dow FROM sliding.parsed_date) = 5::numeric AND sliding.nav_3y_ago > 0::double precision
        UNION ALL
         SELECT sliding.source,
            sliding.scheme_code,
            '5y'::text AS horizon,
            (power(sliding.nav / NULLIF(sliding.nav_5y_ago, 0::double precision), (1.0 / 5.0)::double precision) - 1.0::double precision) * 100.0::double precision AS rolling_cagr
           FROM sliding
          WHERE EXTRACT(dow FROM sliding.parsed_date) = 5::numeric AND sliding.nav_5y_ago > 0::double precision
        )
 SELECT source,
    scheme_code,
    horizon,
    count(*)::integer AS total_observations,
    round(avg(rolling_cagr)::numeric, 2)::double precision AS avg_return,
    round(percentile_cont(0.5::double precision) WITHIN GROUP (ORDER BY rolling_cagr)::numeric, 2)::double precision AS median_return,
    round(min(rolling_cagr)::numeric, 2)::double precision AS min_return,
    round(max(rolling_cagr)::numeric, 2)::double precision AS max_return,
    round(count(*) FILTER (WHERE rolling_cagr > 0::double precision)::numeric * 100.0 / NULLIF(count(*), 0)::numeric, 1)::double precision AS positive_pct,
    round(count(*) FILTER (WHERE rolling_cagr > 12::double precision)::numeric * 100.0 / NULLIF(count(*), 0)::numeric, 1)::double precision AS above_12_pct,
    round(count(*) FILTER (WHERE rolling_cagr > 15::double precision)::numeric * 100.0 / NULLIF(count(*), 0)::numeric, 1)::double precision AS above_15_pct
   FROM windows
  GROUP BY source, scheme_code, horizon
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_yoy_returns" AS (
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
            all_navs.id,
                CASE
                    WHEN all_navs.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN all_navs.date::date
                    ELSE to_date(all_navs.date, 'DD-MM-YYYY'::text)
                END AS parsed_date
           FROM all_navs
        ), cy_tagged AS (
         SELECT parsed.source,
            parsed.scheme_code,
            'CY'::text AS mode,
            EXTRACT(year FROM parsed.parsed_date)::integer::text AS year_label,
            parsed.nav,
            parsed.parsed_date,
            parsed.id
           FROM parsed
        UNION ALL
         SELECT parsed.source,
            parsed.scheme_code,
            'FY'::text AS mode,
            'FY'::text || "right"(
                CASE
                    WHEN EXTRACT(month FROM parsed.parsed_date) >= 4::numeric THEN EXTRACT(year FROM parsed.parsed_date) + 1::numeric
                    ELSE EXTRACT(year FROM parsed.parsed_date)
                END::integer::text, 2) AS year_label,
            parsed.nav,
            parsed.parsed_date,
            parsed.id
           FROM parsed
        ), ranked AS (
         SELECT cy_tagged.source,
            cy_tagged.scheme_code,
            cy_tagged.mode,
            cy_tagged.year_label,
            cy_tagged.nav,
            row_number() OVER (PARTITION BY cy_tagged.source, cy_tagged.scheme_code, cy_tagged.mode, cy_tagged.year_label ORDER BY cy_tagged.parsed_date, cy_tagged.id) AS rn_first,
            row_number() OVER (PARTITION BY cy_tagged.source, cy_tagged.scheme_code, cy_tagged.mode, cy_tagged.year_label ORDER BY cy_tagged.parsed_date DESC, cy_tagged.id DESC) AS rn_last
           FROM cy_tagged
        )
 SELECT source,
    scheme_code,
    mode,
    year_label,
    max(
        CASE
            WHEN rn_first = 1 THEN nav
            ELSE NULL::double precision
        END) AS start_nav,
    max(
        CASE
            WHEN rn_last = 1 THEN nav
            ELSE NULL::double precision
        END) AS end_nav,
    round(
        CASE
            WHEN max(
            CASE
                WHEN rn_first = 1 THEN nav
                ELSE NULL::double precision
            END) > 0::double precision THEN ((max(
            CASE
                WHEN rn_last = 1 THEN nav
                ELSE NULL::double precision
            END) - max(
            CASE
                WHEN rn_first = 1 THEN nav
                ELSE NULL::double precision
            END)) / max(
            CASE
                WHEN rn_first = 1 THEN nav
                ELSE NULL::double precision
            END) * 100::double precision)::numeric
            ELSE 0::numeric
        END, 2)::double precision AS return_pct
   FROM ranked
  WHERE rn_first = 1 OR rn_last = 1
  GROUP BY source, scheme_code, mode, year_label
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_rolling_series" AS (
WITH all_navs AS (
         SELECT 'mf'::text AS source,
            scheme_nav_history.scheme_code,
            scheme_nav_history.nav,
            scheme_nav_history.date
           FROM portfolio.scheme_nav_history
          WHERE scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'zerodha'::text AS source,
            zerodha_scheme_nav_history.scheme_code,
            zerodha_scheme_nav_history.nav,
            zerodha_scheme_nav_history.date
           FROM portfolio.zerodha_scheme_nav_history
          WHERE zerodha_scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'msfl'::text AS source,
            msfl_scheme_nav_history.scheme_code,
            msfl_scheme_nav_history.nav,
            msfl_scheme_nav_history.date
           FROM portfolio.msfl_scheme_nav_history
          WHERE msfl_scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'benchmark'::text AS source,
            benchmark_nav_history.benchmark_code AS scheme_code,
            benchmark_nav_history.nav,
            benchmark_nav_history.date
           FROM portfolio.benchmark_nav_history
          WHERE benchmark_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'watchlist'::text AS source,
            watchlist_scheme_nav_history.scheme_code,
            watchlist_scheme_nav_history.nav,
            watchlist_scheme_nav_history.date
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
        ), sliding AS (
         SELECT parsed.source,
            parsed.scheme_code,
            parsed.parsed_date,
            parsed.nav,
            last_value(parsed.nav) OVER (PARTITION BY parsed.source, parsed.scheme_code ORDER BY parsed.parsed_date RANGE BETWEEN '375 days'::interval PRECEDING AND '365 days'::interval PRECEDING) AS nav_1y_ago,
            last_value(parsed.nav) OVER (PARTITION BY parsed.source, parsed.scheme_code ORDER BY parsed.parsed_date RANGE BETWEEN '1105 days'::interval PRECEDING AND '1095 days'::interval PRECEDING) AS nav_3y_ago,
            last_value(parsed.nav) OVER (PARTITION BY parsed.source, parsed.scheme_code ORDER BY parsed.parsed_date RANGE BETWEEN '1835 days'::interval PRECEDING AND '1825 days'::interval PRECEDING) AS nav_5y_ago
           FROM parsed
        )
 SELECT sliding.source,
    sliding.scheme_code,
    '1y'::text AS horizon,
    sliding.parsed_date::text AS end_date,
    sliding.nav AS end_nav,
    sliding.nav_1y_ago AS start_nav,
    round(((power(sliding.nav / NULLIF(sliding.nav_1y_ago, 0::double precision), 1.0::double precision) - 1.0::double precision) * 100.0::double precision)::numeric, 2)::double precision AS rolling_cagr
   FROM sliding
  WHERE EXTRACT(dow FROM sliding.parsed_date) = 5::numeric AND sliding.nav_1y_ago > 0::double precision
UNION ALL
 SELECT sliding.source,
    sliding.scheme_code,
    '3y'::text AS horizon,
    sliding.parsed_date::text AS end_date,
    sliding.nav AS end_nav,
    sliding.nav_3y_ago AS start_nav,
    round(((power(sliding.nav / NULLIF(sliding.nav_3y_ago, 0::double precision), (1.0 / 3.0)::double precision) - 1.0::double precision) * 100.0::double precision)::numeric, 2)::double precision AS rolling_cagr
   FROM sliding
  WHERE EXTRACT(dow FROM sliding.parsed_date) = 5::numeric AND sliding.nav_3y_ago > 0::double precision
UNION ALL
 SELECT sliding.source,
    sliding.scheme_code,
    '5y'::text AS horizon,
    sliding.parsed_date::text AS end_date,
    sliding.nav AS end_nav,
    sliding.nav_5y_ago AS start_nav,
    round(((power(sliding.nav / NULLIF(sliding.nav_5y_ago, 0::double precision), (1.0 / 5.0)::double precision) - 1.0::double precision) * 100.0::double precision)::numeric, 2)::double precision AS rolling_cagr
   FROM sliding
  WHERE EXTRACT(dow FROM sliding.parsed_date) = 5::numeric AND sliding.nav_5y_ago > 0::double precision
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_allocation_breakdown" AS (
WITH raw_alloc AS (
         SELECT 'mf'::text AS source,
            hs.report_id,
            'category'::text AS dimension,
            COALESCE(NULLIF(s.category, ''::text), 'Unclassified'::text) AS bucket_name,
            hs.purchase_value AS invested,
            hs.current_value AS current_val,
            hs.gain
           FROM portfolio.holdings_snapshot hs
             JOIN portfolio.schemes s ON s.id = hs.scheme_id
          WHERE hs.current_value > 0::double precision
        UNION ALL
         SELECT 'mf'::text AS source,
            hs.report_id,
            'amc'::text AS dimension,
            COALESCE(NULLIF(split_part(s.name, ' '::text, 1), ''::text), 'Other'::text) AS bucket_name,
            hs.purchase_value AS invested,
            hs.current_value AS current_val,
            hs.gain
           FROM portfolio.holdings_snapshot hs
             JOIN portfolio.schemes s ON s.id = hs.scheme_id
          WHERE hs.current_value > 0::double precision
        UNION ALL
         SELECT 'zerodha'::text AS source,
            zh.report_id,
            'category'::text AS dimension,
            COALESCE(NULLIF(zs.category, ''::text), 'Unclassified'::text) AS bucket_name,
            zh.invested_value AS invested,
            zh.current_value AS current_val,
            zh.unrealized_pnl AS gain
           FROM portfolio.zerodha_holdings zh
             JOIN portfolio.zerodha_schemes zs ON zs.id = zh.scheme_id
          WHERE zh.current_value > 0::double precision
        UNION ALL
         SELECT 'zerodha'::text AS source,
            zh.report_id,
            'sector'::text AS dimension,
            COALESCE(NULLIF(zs.sector, ''::text), 'Unclassified'::text) AS bucket_name,
            zh.invested_value AS invested,
            zh.current_value AS current_val,
            zh.unrealized_pnl AS gain
           FROM portfolio.zerodha_holdings zh
             JOIN portfolio.zerodha_schemes zs ON zs.id = zh.scheme_id
          WHERE zh.current_value > 0::double precision
        UNION ALL
         SELECT 'zerodha'::text AS source,
            zh.report_id,
            'market_cap'::text AS dimension,
            COALESCE(NULLIF(zs.market_cap_category, ''::text), 'Unclassified'::text) AS bucket_name,
            zh.invested_value AS invested,
            zh.current_value AS current_val,
            zh.unrealized_pnl AS gain
           FROM portfolio.zerodha_holdings zh
             JOIN portfolio.zerodha_schemes zs ON zs.id = zh.scheme_id
          WHERE zh.current_value > 0::double precision
        UNION ALL
         SELECT 'msfl'::text AS source,
            mh.report_id,
            'sector'::text AS dimension,
            COALESCE(NULLIF(ms.sector, ''::text), 'Unclassified'::text) AS bucket_name,
            mh.invested_value AS invested,
            mh.current_value AS current_val,
            mh.unrealized_pnl AS gain
           FROM portfolio.msfl_holdings mh
             JOIN portfolio.msfl_schemes ms ON ms.id = mh.scheme_id
          WHERE mh.current_value > 0::double precision
        UNION ALL
         SELECT 'msfl'::text AS source,
            mh.report_id,
            'market_cap'::text AS dimension,
            COALESCE(NULLIF(ms.market_cap_category, ''::text), 'Unclassified'::text) AS bucket_name,
            mh.invested_value AS invested,
            mh.current_value AS current_val,
            mh.unrealized_pnl AS gain
           FROM portfolio.msfl_holdings mh
             JOIN portfolio.msfl_schemes ms ON ms.id = mh.scheme_id
          WHERE mh.current_value > 0::double precision
        ), grouped AS (
         SELECT raw_alloc.source,
            raw_alloc.report_id,
            raw_alloc.dimension,
            raw_alloc.bucket_name,
            count(*)::integer AS holding_count,
            round(sum(raw_alloc.invested)::numeric, 2)::double precision AS invested_value,
            round(sum(raw_alloc.current_val)::numeric, 2)::double precision AS current_value,
            round(sum(raw_alloc.gain)::numeric, 2)::double precision AS gain
           FROM raw_alloc
          GROUP BY raw_alloc.source, raw_alloc.report_id, raw_alloc.dimension, raw_alloc.bucket_name
        )
 SELECT source,
    report_id,
    dimension,
    bucket_name,
    holding_count,
    invested_value,
    current_value,
    gain,
        CASE
            WHEN invested_value > 0::double precision THEN round((gain / invested_value * 100.0::double precision)::numeric, 2)::double precision
            ELSE 0::double precision
        END AS abs_return_pct,
        CASE
            WHEN sum(current_value) OVER (PARTITION BY source, report_id, dimension) > 0::double precision THEN round((current_value / sum(current_value) OVER (PARTITION BY source, report_id, dimension) * 100.0::double precision)::numeric, 2)::double precision
            ELSE 0::double precision
        END AS weight_pct
   FROM grouped g
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_audit_reconciliation" AS (
WITH mf_tx_units AS (
         SELECT COALESCE(transactions.member_id, 0) AS member_id,
            transactions.scheme_id,
            COALESCE(transactions.folio_no, ''::text) AS folio_no,
            count(*)::integer AS tx_count,
            sum(
                CASE
                    WHEN (upper(COALESCE(transactions.type, ''::text)) = ANY (ARRAY['BUY'::text, 'PURCHASE'::text, 'SIP'::text, 'SWITCH IN'::text, 'SWITCH_IN'::text, 'ADD'::text, 'ADDITIONAL PURCHASE'::text, 'DIVIDEND REINVEST'::text])) OR upper(COALESCE(transactions.transaction_type, ''::text)) ~ '(PURCHASE|SIP|SWITCH IN|BUY|REINVEST|ALLOT)'::text THEN transactions.units
                    ELSE - transactions.units
                END) AS ledger_units
           FROM portfolio.transactions
          GROUP BY (COALESCE(transactions.member_id, 0)), transactions.scheme_id, (COALESCE(transactions.folio_no, ''::text))
        ), mf_hold_grouped AS (
         SELECT hs.report_id,
            COALESCE(hs.member_id, 0) AS member_id,
            hs.scheme_id,
            COALESCE(hs.folio_no, ''::text) AS folio_no,
            sum(hs.balance_units) AS snapshot_units
           FROM portfolio.holdings_snapshot hs
          WHERE hs.balance_units > 0.0001::double precision
          GROUP BY hs.report_id, (COALESCE(hs.member_id, 0)), hs.scheme_id, (COALESCE(hs.folio_no, ''::text))
        ), mf_audit AS (
         SELECT 'mf'::text AS source,
            hg.report_id,
            hg.member_id,
            hg.scheme_id,
            hg.folio_no,
            round(hg.snapshot_units::numeric, 4)::double precision AS snapshot_units,
            round(COALESCE(tu.ledger_units, 0::double precision)::numeric, 4)::double precision AS ledger_units,
            round((hg.snapshot_units - COALESCE(tu.ledger_units, 0::double precision))::numeric, 4)::double precision AS unit_diff,
                CASE
                    WHEN COALESCE(tu.tx_count, 0) = 0 THEN 'MISSING_TX'::text
                    WHEN abs(hg.snapshot_units - COALESCE(tu.ledger_units, 0::double precision)) <= 0.01::double precision THEN 'MATCHED'::text
                    ELSE 'MISMATCH'::text
                END AS status
           FROM mf_hold_grouped hg
             LEFT JOIN mf_tx_units tu ON tu.member_id = hg.member_id AND tu.scheme_id = hg.scheme_id AND tu.folio_no = hg.folio_no
        ), z_tx_units AS (
         SELECT zerodha_transactions.scheme_id,
            count(*)::integer AS tx_count,
            sum(
                CASE
                    WHEN upper(COALESCE(zerodha_transactions.type, ''::text)) = ANY (ARRAY['BUY'::text, 'PURCHASE'::text, 'SIP'::text, 'ALLOT'::text]) THEN zerodha_transactions.units
                    ELSE - zerodha_transactions.units
                END) AS ledger_units
           FROM portfolio.zerodha_transactions
          GROUP BY zerodha_transactions.scheme_id
        ), z_hold_grouped AS (
         SELECT zh.report_id,
            COALESCE(max(zm.id), 0) AS member_id,
            zh.scheme_id,
            sum(zh.quantity) AS snapshot_units
           FROM portfolio.zerodha_holdings zh
             JOIN portfolio.zerodha_reports zr ON zr.id = zh.report_id
             LEFT JOIN portfolio.zerodha_members zm ON zm.client_id = zr.client_id
          WHERE zh.quantity > 0.0001::double precision
          GROUP BY zh.report_id, zh.scheme_id
        ), z_audit AS (
         SELECT 'zerodha'::text AS source,
            zg.report_id,
            zg.member_id,
            zg.scheme_id,
            ''::text AS folio_no,
            round(zg.snapshot_units::numeric, 4)::double precision AS snapshot_units,
            round(COALESCE(zu.ledger_units, 0::double precision)::numeric, 4)::double precision AS ledger_units,
            round((zg.snapshot_units - COALESCE(zu.ledger_units, 0::double precision))::numeric, 4)::double precision AS unit_diff,
                CASE
                    WHEN COALESCE(zu.tx_count, 0) = 0 THEN 'MISSING_TX'::text
                    WHEN abs(zg.snapshot_units - COALESCE(zu.ledger_units, 0::double precision)) <= 0.01::double precision THEN 'MATCHED'::text
                    ELSE 'MISMATCH'::text
                END AS status
           FROM z_hold_grouped zg
             LEFT JOIN z_tx_units zu ON zu.scheme_id = zg.scheme_id
        )
 SELECT mf_audit.source,
    mf_audit.report_id,
    mf_audit.member_id,
    mf_audit.scheme_id,
    mf_audit.folio_no,
    mf_audit.snapshot_units,
    mf_audit.ledger_units,
    mf_audit.unit_diff,
    mf_audit.status
   FROM mf_audit
UNION ALL
 SELECT z_audit.source,
    z_audit.report_id,
    z_audit.member_id,
    z_audit.scheme_id,
    z_audit.folio_no,
    z_audit.snapshot_units,
    z_audit.ledger_units,
    z_audit.unit_diff,
    z_audit.status
   FROM z_audit
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_trailing_returns" AS (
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
        ), base AS (
         SELECT l.source,
            l.scheme_code,
            l.latest_nav,
            l.latest_date,
            l.latest_parsed_date,
            l.first_nav,
            l.first_parsed_date,
            ( SELECT p.nav
                   FROM parsed p
                  WHERE p.source = l.source AND p.scheme_code = l.scheme_code AND p.parsed_date <= (l.latest_parsed_date - '1 mon'::interval)::date
                  ORDER BY p.parsed_date DESC
                 LIMIT 1) AS nav_1m,
            ( SELECT p.nav
                   FROM parsed p
                  WHERE p.source = l.source AND p.scheme_code = l.scheme_code AND p.parsed_date <= (l.latest_parsed_date - '3 mons'::interval)::date
                  ORDER BY p.parsed_date DESC
                 LIMIT 1) AS nav_3m,
            ( SELECT p.nav
                   FROM parsed p
                  WHERE p.source = l.source AND p.scheme_code = l.scheme_code AND p.parsed_date <= (l.latest_parsed_date - '6 mons'::interval)::date
                  ORDER BY p.parsed_date DESC
                 LIMIT 1) AS nav_6m,
            ( SELECT p.nav
                   FROM parsed p
                  WHERE p.source = l.source AND p.scheme_code = l.scheme_code AND p.parsed_date <= (l.latest_parsed_date - '1 year'::interval)::date
                  ORDER BY p.parsed_date DESC
                 LIMIT 1) AS nav_1y,
            ( SELECT p.nav
                   FROM parsed p
                  WHERE p.source = l.source AND p.scheme_code = l.scheme_code AND p.parsed_date <= (l.latest_parsed_date - '3 years'::interval)::date
                  ORDER BY p.parsed_date DESC
                 LIMIT 1) AS nav_3y,
            ( SELECT p.nav
                   FROM parsed p
                  WHERE p.source = l.source AND p.scheme_code = l.scheme_code AND p.parsed_date <= (l.latest_parsed_date - '5 years'::interval)::date
                  ORDER BY p.parsed_date DESC
                 LIMIT 1) AS nav_5y
           FROM portfolio.mv_all_latest_nav l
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
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_advanced_ratios" AS (
WITH all_navs AS (
         SELECT 'mf'::text AS source,
            scheme_nav_history.scheme_code,
            scheme_nav_history.nav,
            scheme_nav_history.date
           FROM portfolio.scheme_nav_history
          WHERE scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'zerodha'::text AS source,
            zerodha_scheme_nav_history.scheme_code,
            zerodha_scheme_nav_history.nav,
            zerodha_scheme_nav_history.date
           FROM portfolio.zerodha_scheme_nav_history
          WHERE zerodha_scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'msfl'::text AS source,
            msfl_scheme_nav_history.scheme_code,
            msfl_scheme_nav_history.nav,
            msfl_scheme_nav_history.date
           FROM portfolio.msfl_scheme_nav_history
          WHERE msfl_scheme_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'benchmark'::text AS source,
            benchmark_nav_history.benchmark_code AS scheme_code,
            benchmark_nav_history.nav,
            benchmark_nav_history.date
           FROM portfolio.benchmark_nav_history
          WHERE benchmark_nav_history.nav > 0::double precision
        UNION ALL
         SELECT 'watchlist'::text AS source,
            watchlist_scheme_nav_history.scheme_code,
            watchlist_scheme_nav_history.nav,
            watchlist_scheme_nav_history.date
           FROM portfolio.watchlist_scheme_nav_history
          WHERE watchlist_scheme_nav_history.nav > 0::double precision
        ), parsed AS (
         SELECT a.source,
            a.scheme_code,
            a.nav,
                CASE
                    WHEN a.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN a.date::date
                    ELSE to_date(a.date, 'DD-MM-YYYY'::text)
                END AS parsed_date
           FROM all_navs a
        ), bucketed AS (
         SELECT p.source,
            p.scheme_code,
            floor((l.latest_parsed_date - p.parsed_date)::numeric / 7.0)::integer AS step_idx,
            NULLIF(split_part(max((to_char(p.parsed_date::timestamp with time zone, 'YYYY-MM-DD'::text) || '|'::text) || p.nav::text), '|'::text, 2), ''::text)::double precision AS nav
           FROM parsed p
             JOIN portfolio.mv_all_latest_nav l ON l.source = p.source AND l.scheme_code = p.scheme_code
          WHERE p.parsed_date <= l.latest_parsed_date AND p.parsed_date >= (l.latest_parsed_date - 760)
          GROUP BY p.source, p.scheme_code, (floor((l.latest_parsed_date - p.parsed_date)::numeric / 7.0)::integer)
        ), bench_latest AS (
         SELECT mv_all_latest_nav.latest_parsed_date
           FROM portfolio.mv_all_latest_nav
          WHERE mv_all_latest_nav.source = 'benchmark'::text AND mv_all_latest_nav.scheme_code = '120716'::text
         LIMIT 1
        ), bench_bucketed AS (
         SELECT floor((l.latest_parsed_date - p.parsed_date)::numeric / 7.0)::integer AS step_idx,
            NULLIF(split_part(max((to_char(p.parsed_date::timestamp with time zone, 'YYYY-MM-DD'::text) || '|'::text) || p.nav::text), '|'::text, 2), ''::text)::double precision AS nav
           FROM parsed p
             CROSS JOIN bench_latest l
          WHERE p.source = 'benchmark'::text AND p.scheme_code = '120716'::text AND p.parsed_date <= l.latest_parsed_date AND p.parsed_date >= (l.latest_parsed_date - 760)
          GROUP BY (floor((l.latest_parsed_date - p.parsed_date)::numeric / 7.0)::integer)
        ), grid AS (
         SELECT l.source,
            l.scheme_code,
            s.step_idx,
            b.nav AS raw_fund_nav,
            bb.nav AS raw_bench_nav
           FROM portfolio.mv_all_latest_nav l
             CROSS JOIN generate_series(0, 104) s(step_idx)
             LEFT JOIN bucketed b ON b.source = l.source AND b.scheme_code = l.scheme_code AND b.step_idx = s.step_idx
             LEFT JOIN bench_bucketed bb ON bb.step_idx = s.step_idx
        ), filled AS (
         SELECT grid.source,
            grid.scheme_code,
            grid.step_idx,
            (array_remove(array_agg(grid.raw_fund_nav) OVER (PARTITION BY grid.source, grid.scheme_code ORDER BY grid.step_idx DESC), NULL::double precision))[COALESCE(array_length(array_remove(array_agg(grid.raw_fund_nav) OVER (PARTITION BY grid.source, grid.scheme_code ORDER BY grid.step_idx DESC), NULL::double precision), 1), 1)] AS fund_nav,
            (array_remove(array_agg(grid.raw_bench_nav) OVER (PARTITION BY grid.source, grid.scheme_code ORDER BY grid.step_idx DESC), NULL::double precision))[COALESCE(array_length(array_remove(array_agg(grid.raw_bench_nav) OVER (PARTITION BY grid.source, grid.scheme_code ORDER BY grid.step_idx DESC), NULL::double precision), 1), 1)] AS bench_nav
           FROM grid
        ), aligned AS (
         SELECT filled.source,
            filled.scheme_code,
            filled.step_idx,
            filled.fund_nav,
            filled.bench_nav
           FROM filled
          WHERE filled.fund_nav > 0::double precision AND filled.bench_nav > 0::double precision
        ), weekly_rets AS (
         SELECT aligned.source,
            aligned.scheme_code,
            (aligned.fund_nav - lag(aligned.fund_nav) OVER (PARTITION BY aligned.source, aligned.scheme_code ORDER BY aligned.step_idx DESC)) / NULLIF(lag(aligned.fund_nav) OVER (PARTITION BY aligned.source, aligned.scheme_code ORDER BY aligned.step_idx DESC), 0::double precision) AS r_f,
            (aligned.bench_nav - lag(aligned.bench_nav) OVER (PARTITION BY aligned.source, aligned.scheme_code ORDER BY aligned.step_idx DESC)) / NULLIF(lag(aligned.bench_nav) OVER (PARTITION BY aligned.source, aligned.scheme_code ORDER BY aligned.step_idx DESC), 0::double precision) AS r_b
           FROM aligned
        ), stats AS (
         SELECT weekly_rets.source,
            weekly_rets.scheme_code,
            count(*) AS n_obs,
            avg(weekly_rets.r_f) * 52::double precision * 100::double precision AS mean_annual,
            avg(weekly_rets.r_b) * 52::double precision * 100::double precision AS mean_bench_annual,
            stddev_samp(weekly_rets.r_f) * sqrt(52::double precision) * 100::double precision AS std_dev,
            covar_samp(weekly_rets.r_f, weekly_rets.r_b) / NULLIF(var_samp(weekly_rets.r_b), 0::double precision) AS beta,
            sqrt(avg(
                CASE
                    WHEN weekly_rets.r_f < 0::double precision THEN power(weekly_rets.r_f, 2::double precision)
                    ELSE 0::double precision
                END)) * sqrt(52::double precision) * 100::double precision AS downside_dev
           FROM weekly_rets
          WHERE weekly_rets.r_f IS NOT NULL AND weekly_rets.r_b IS NOT NULL
          GROUP BY weekly_rets.source, weekly_rets.scheme_code
         HAVING count(*) >= 10
        )
 SELECT source,
    scheme_code,
    round(mean_annual::numeric, 2)::double precision AS mean,
    round(COALESCE(std_dev, 0::double precision)::numeric, 2)::double precision AS std_dev,
    round(COALESCE(beta, 1.0::double precision)::numeric, 2)::double precision AS beta,
    round((mean_annual - (6.5::double precision + COALESCE(beta, 1.0::double precision) * (mean_bench_annual - 6.5::double precision)))::numeric, 2)::double precision AS alpha,
    round(COALESCE((mean_annual - 6.5::double precision) / NULLIF(std_dev, 0::double precision), 0::double precision)::numeric, 2)::double precision AS sharpe,
    round(COALESCE((mean_annual - 6.5::double precision) / NULLIF(downside_dev, 0::double precision), 0::double precision)::numeric, 2)::double precision AS sortino
   FROM stats
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_fy_performance" AS (
WITH tx_norm AS (
         SELECT 'mf'::text AS source,
                CASE
                    WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN t.date::date
                    ELSE to_date(t.date, 'DD-MM-YYYY'::text)
                END AS tx_date,
                CASE
                    WHEN (upper(COALESCE(t.type, ''::text)) = ANY (ARRAY['BUY'::text, 'PURCHASE'::text, 'SIP'::text, 'SWITCH IN'::text, 'SWITCH_IN'::text, 'ADD'::text, 'ADDITIONAL PURCHASE'::text, 'DIVIDEND REINVEST'::text])) OR upper(COALESCE(t.transaction_type, ''::text)) ~ '(PURCHASE|SIP|SWITCH IN|BUY|REINVEST|ALLOT)'::text THEN true
                    ELSE false
                END AS is_buy,
            t.amount + COALESCE(t.stamp_duty, 0::double precision) AS gross_amount
           FROM portfolio.transactions t
          WHERE upper(COALESCE(t.transaction_type, t.type, ''::text)) !~~ 'STP%'::text AND upper(COALESCE(t.transaction_type, t.type, ''::text)) !~~ 'SYSTEMATIC TRANSFER%'::text
        UNION ALL
         SELECT 'zerodha'::text AS source,
                CASE
                    WHEN zt.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN zt.date::date
                    ELSE to_date(zt.date, 'DD-MM-YYYY'::text)
                END AS tx_date,
                CASE
                    WHEN upper(COALESCE(zt.type, ''::text)) = ANY (ARRAY['BUY'::text, 'PURCHASE'::text, 'SIP'::text, 'ALLOT'::text]) THEN true
                    ELSE false
                END AS is_buy,
            zt.amount + COALESCE(zt.stamp_duty, 0::double precision) AS gross_amount
           FROM portfolio.zerodha_transactions zt
        ), fy_bounds AS (
         SELECT tx_norm.source,
                CASE
                    WHEN EXTRACT(month FROM tx_norm.tx_date) >= 4::numeric THEN EXTRACT(year FROM tx_norm.tx_date)
                    ELSE EXTRACT(year FROM tx_norm.tx_date) - 1::numeric
                END::integer AS fy_start_year
           FROM tx_norm
          GROUP BY tx_norm.source, (
                CASE
                    WHEN EXTRACT(month FROM tx_norm.tx_date) >= 4::numeric THEN EXTRACT(year FROM tx_norm.tx_date)
                    ELSE EXTRACT(year FROM tx_norm.tx_date) - 1::numeric
                END::integer)
        ), fy_list AS (
         SELECT fy_bounds.source,
            'FY'::text || "right"((fy_bounds.fy_start_year + 1)::text, 2) AS fy_label,
            make_date(fy_bounds.fy_start_year, 4, 1) AS start_date,
            LEAST(CURRENT_DATE, make_date(fy_bounds.fy_start_year + 1, 3, 31)) AS end_date
           FROM fy_bounds
        ), rep_vals AS (
         SELECT 'mf'::text AS source,
                CASE
                    WHEN r.as_of_date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN r.as_of_date::date
                    ELSE to_date(r.as_of_date, 'DD-MM-YYYY'::text)
                END AS rep_date,
            sum(hs.purchase_value) AS invested_val,
            sum(hs.current_value) AS current_val
           FROM portfolio.reports r
             JOIN portfolio.holdings_snapshot hs ON hs.report_id = r.id
          WHERE hs.current_value > 0::double precision
          GROUP BY r.id, r.as_of_date
        UNION ALL
         SELECT 'zerodha'::text AS source,
                CASE
                    WHEN zr.as_of_date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN zr.as_of_date::date
                    ELSE to_date(zr.as_of_date, 'DD-MM-YYYY'::text)
                END AS rep_date,
            sum(zh.invested_value) AS invested_val,
            sum(zh.current_value) AS current_val
           FROM portfolio.zerodha_reports zr
             JOIN portfolio.zerodha_holdings zh ON zh.report_id = zr.id
          WHERE zh.current_value > 0::double precision
          GROUP BY zr.id, zr.as_of_date
        ), fy_joined AS (
         SELECT f.source,
            f.fy_label,
            f.start_date,
            f.end_date,
            GREATEST(1, f.end_date - f.start_date) AS fy_days,
            COALESCE(( SELECT rv.current_val
                   FROM rep_vals rv
                  WHERE rv.source = f.source AND rv.rep_date <= f.start_date
                  ORDER BY rv.rep_date DESC
                 LIMIT 1), 0::double precision) AS opening_valuation,
            COALESCE(( SELECT rv.invested_val
                   FROM rep_vals rv
                  WHERE rv.source = f.source AND rv.rep_date <= f.start_date
                  ORDER BY rv.rep_date DESC
                 LIMIT 1), 0::double precision) AS opening_invested,
            COALESCE(( SELECT rv.current_val
                   FROM rep_vals rv
                  WHERE rv.source = f.source AND rv.rep_date <= f.end_date
                  ORDER BY rv.rep_date DESC
                 LIMIT 1), 0::double precision) AS closing_valuation,
            COALESCE(sum(
                CASE
                    WHEN tx.is_buy THEN tx.gross_amount
                    ELSE 0::double precision
                END), 0::double precision) AS fy_invested,
            COALESCE(sum(
                CASE
                    WHEN NOT tx.is_buy THEN tx.gross_amount
                    ELSE 0::double precision
                END), 0::double precision) AS fy_sold,
            array_agg(
                CASE
                    WHEN tx.is_buy THEN - tx.gross_amount
                    ELSE tx.gross_amount
                END ORDER BY tx.tx_date) FILTER (WHERE tx.tx_date IS NOT NULL) AS tx_amounts,
            array_agg(tx.tx_date ORDER BY tx.tx_date) FILTER (WHERE tx.tx_date IS NOT NULL) AS tx_dates,
            ( SELECT b.nav
                   FROM portfolio.benchmark_nav_history b
                  WHERE b.benchmark_code = '120716'::text AND b.nav > 0::double precision AND
                        CASE
                            WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                            ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                        END <= f.start_date
                  ORDER BY (
                        CASE
                            WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                            ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                        END) DESC
                 LIMIT 1) AS start_bnav,
            ( SELECT b.nav
                   FROM portfolio.benchmark_nav_history b
                  WHERE b.benchmark_code = '120716'::text AND b.nav > 0::double precision AND
                        CASE
                            WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                            ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                        END <= f.end_date
                  ORDER BY (
                        CASE
                            WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                            ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                        END) DESC
                 LIMIT 1) AS end_bnav
           FROM fy_list f
             LEFT JOIN tx_norm tx ON tx.source = f.source AND tx.tx_date >= f.start_date AND tx.tx_date <= f.end_date
          GROUP BY f.source, f.fy_label, f.start_date, f.end_date
        )
 SELECT source,
    fy_label,
    start_date::text AS start_date,
    end_date::text AS end_date,
    round(opening_invested::numeric, 2)::double precision AS opening_invested,
    round(opening_valuation::numeric, 2)::double precision AS opening_valuation,
    round(fy_invested::numeric, 2)::double precision AS fy_invested,
    round(fy_sold::numeric, 2)::double precision AS fy_sold,
    round(closing_valuation::numeric, 2)::double precision AS closing_valuation,
    round((closing_valuation - (opening_valuation + (fy_invested - fy_sold)))::numeric, 2)::double precision AS net_gain,
        CASE
            WHEN (opening_valuation + fy_invested) > 0::double precision THEN round(((closing_valuation - (opening_valuation + (fy_invested - fy_sold))) / (opening_valuation + fy_invested) * 100.0::double precision)::numeric, 2)::double precision
            ELSE 0::double precision
        END AS abs_return,
        CASE
            WHEN fy_days < 30 AND (opening_valuation + fy_invested) > 0::double precision THEN round(((closing_valuation - (opening_valuation + (fy_invested - fy_sold))) / (opening_valuation + fy_invested) * 100.0::double precision)::numeric, 2)::double precision
            ELSE portfolio.calc_xirr((
            CASE
                WHEN opening_valuation > 0::double precision THEN ARRAY[- opening_valuation]
                ELSE ARRAY[]::double precision[]
            END || COALESCE(tx_amounts, ARRAY[]::double precision[])) ||
            CASE
                WHEN closing_valuation > 0::double precision THEN ARRAY[closing_valuation]
                ELSE ARRAY[]::double precision[]
            END, (
            CASE
                WHEN opening_valuation > 0::double precision THEN ARRAY[start_date]
                ELSE ARRAY[]::date[]
            END || COALESCE(tx_dates, ARRAY[]::date[])) ||
            CASE
                WHEN closing_valuation > 0::double precision THEN ARRAY[end_date]
                ELSE ARRAY[]::date[]
            END)
        END AS fy_xirr,
        CASE
            WHEN (opening_valuation + fy_invested) <= 0::double precision THEN 0::double precision
            WHEN fy_days < 30 THEN round(((closing_valuation - (opening_valuation + (fy_invested - fy_sold))) / (opening_valuation + fy_invested) * 100.0::double precision)::numeric, 2)::double precision
            WHEN fy_days <= 365 THEN round(((closing_valuation - (opening_valuation + (fy_invested - fy_sold))) / (opening_valuation + fy_invested) * 100.0::double precision * 365.0::double precision / fy_days::double precision)::numeric, 2)::double precision
            ELSE round(((power((closing_valuation + fy_sold) / (opening_valuation + fy_invested), (365.25 / fy_days::numeric)::double precision) - 1.0::double precision) * 100.0::double precision)::numeric, 2)::double precision
        END AS fy_cagr,
        CASE
            WHEN start_bnav > 0::double precision AND end_bnav > 0::double precision THEN round(
            CASE
                WHEN fy_days < 30 THEN (end_bnav - start_bnav) / start_bnav * 100.0::double precision
                WHEN fy_days <= 365 THEN (end_bnav - start_bnav) / start_bnav * 100.0::double precision * 365.0::double precision / fy_days::double precision
                ELSE (power(end_bnav / start_bnav, (365.25 / fy_days::numeric)::double precision) - 1.0::double precision) * 100.0::double precision
            END::numeric, 2)::double precision
            ELSE 0::double precision
        END AS benchmark_cagr
   FROM fy_joined
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_holdings_metrics" AS (
WITH bench_nav AS (
         SELECT benchmark_nav_history.benchmark_code,
            benchmark_nav_history.nav,
                CASE
                    WHEN benchmark_nav_history.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN benchmark_nav_history.date::date
                    ELSE to_date(benchmark_nav_history.date, 'DD-MM-YYYY'::text)
                END AS parsed_date
           FROM portfolio.benchmark_nav_history
          WHERE benchmark_nav_history.nav > 0::double precision
        ), mf_base AS (
         SELECT hs.id AS hs_id,
            hs.report_id,
            hs.member_id,
            hs.scheme_id,
            COALESCE(s.scheme_code_api, ''::text) AS scheme_code,
            hs.folio_no,
            r.as_of_date,
                CASE
                    WHEN r.as_of_date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN r.as_of_date::date
                    ELSE to_date(r.as_of_date, 'DD-MM-YYYY'::text)
                END AS as_of_parsed,
            hs.purchase_value,
            hs.current_nav,
            hs.current_value,
            hs.gain,
            hs.absolute_return,
            hs.holding_days,
            hs.cagr AS snapshot_cagr,
            COALESCE(( SELECT br.benchmark_code
                   FROM portfolio.benchmark_rules br
                  WHERE br.scheme_name_pattern IS NOT NULL AND br.scheme_name_pattern <> ''::text AND s.name ~* br.scheme_name_pattern OR br.category_pattern IS NOT NULL AND br.category_pattern <> ''::text AND s.category ~* br.category_pattern
                  ORDER BY br.priority DESC, br.id
                 LIMIT 1), '120716'::text) AS benchmark_code
           FROM portfolio.holdings_snapshot hs
             JOIN portfolio.reports r ON r.id = hs.report_id
             JOIN portfolio.schemes s ON s.id = hs.scheme_id
          WHERE hs.current_value > 0::double precision
        ), mf_txs AS (
         SELECT mb.hs_id,
            mb.benchmark_code,
                CASE
                    WHEN (upper(COALESCE(t.type, ''::text)) = ANY (ARRAY['BUY'::text, 'PURCHASE'::text, 'SIP'::text, 'SWITCH IN'::text, 'SWITCH_IN'::text, 'ADD'::text, 'ADDITIONAL PURCHASE'::text, 'DIVIDEND REINVEST'::text])) OR upper(COALESCE(t.transaction_type, ''::text)) ~ '(PURCHASE|SIP|SWITCH IN|BUY|REINVEST|ALLOT)'::text THEN - abs(t.amount + COALESCE(t.stamp_duty, 0::double precision))
                    ELSE abs(t.amount - COALESCE(t.stamp_duty, 0::double precision))
                END AS cf_amount,
                CASE
                    WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN t.date::date
                    ELSE to_date(t.date, 'DD-MM-YYYY'::text)
                END AS cf_date
           FROM mf_base mb
             JOIN portfolio.transactions t ON t.member_id = mb.member_id AND t.scheme_id = mb.scheme_id AND COALESCE(t.folio_no, ''::text) = COALESCE(mb.folio_no, ''::text)
          WHERE
                CASE
                    WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN t.date::date
                    ELSE to_date(t.date, 'DD-MM-YYYY'::text)
                END <= mb.as_of_parsed
        ), distinct_bench_lookup_dates AS (
         SELECT DISTINCT mf_txs.benchmark_code,
            mf_txs.cf_date AS target_date
           FROM mf_txs
        UNION
         SELECT DISTINCT mf_base.benchmark_code,
            mf_base.as_of_parsed AS target_date
           FROM mf_base
        ), bench_lookup AS (
         SELECT d.benchmark_code,
            d.target_date,
            ( SELECT b.nav
                   FROM portfolio.benchmark_nav_history b
                  WHERE b.benchmark_code = d.benchmark_code AND b.nav > 0::double precision AND
                        CASE
                            WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                            ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                        END <= d.target_date
                  ORDER BY (
                        CASE
                            WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date
                            ELSE to_date(b.date, 'DD-MM-YYYY'::text)
                        END) DESC
                 LIMIT 1) AS nav
           FROM distinct_bench_lookup_dates d
        ), mf_tx_bench AS (
         SELECT mt.hs_id,
            mt.cf_amount,
            mt.cf_date,
            bl.nav AS bench_nav,
                CASE
                    WHEN bl.nav > 0::double precision THEN (- mt.cf_amount) / bl.nav
                    ELSE 0::double precision
                END AS bench_units
           FROM mf_txs mt
             LEFT JOIN bench_lookup bl ON bl.benchmark_code = mt.benchmark_code AND bl.target_date = mt.cf_date
        ), mf_agg AS (
         SELECT mb.hs_id,
            mb.report_id,
            mb.member_id,
            mb.scheme_id,
            mb.scheme_code,
            mb.folio_no,
            mb.as_of_date,
            mb.as_of_parsed,
            mb.purchase_value,
            mb.current_nav,
            mb.current_value,
            mb.gain,
            mb.absolute_return,
            mb.holding_days,
            mb.snapshot_cagr,
            mb.benchmark_code,
            count(mtb.cf_date)::integer AS tx_count,
            min(mtb.cf_date) AS first_tx_date,
            array_agg(mtb.cf_amount ORDER BY mtb.cf_date) AS raw_amounts,
            array_agg(mtb.cf_date ORDER BY mtb.cf_date) AS raw_dates,
            sum(mtb.bench_units) AS total_bench_units,
            max(bl_end.nav) AS end_bench_nav,
            ( SELECT bl.nav
                   FROM bench_lookup bl
                  WHERE bl.benchmark_code = mb.benchmark_code AND bl.target_date = min(mtb.cf_date)
                 LIMIT 1) AS start_bench_nav
           FROM mf_base mb
             LEFT JOIN mf_tx_bench mtb ON mtb.hs_id = mb.hs_id
             LEFT JOIN bench_lookup bl_end ON bl_end.benchmark_code = mb.benchmark_code AND bl_end.target_date = mb.as_of_parsed
          GROUP BY mb.hs_id, mb.report_id, mb.member_id, mb.scheme_id, mb.scheme_code, mb.folio_no, mb.as_of_date, mb.as_of_parsed, mb.purchase_value, mb.current_nav, mb.current_value, mb.gain, mb.absolute_return, mb.holding_days, mb.snapshot_cagr, mb.benchmark_code
        ), mf_calc AS (
         SELECT 'mf'::text AS source,
            ma.report_id,
            'hs:'::text || ma.hs_id::text AS holding_key,
            ma.member_id,
            ma.scheme_id,
            ma.scheme_code,
            ma.folio_no,
            'mutual_fund'::text AS holding_type,
            ma.benchmark_code,
            ma.as_of_date,
            ma.purchase_value AS invested_value,
            ma.current_value,
            ma.gain,
            ma.absolute_return,
            ma.holding_days,
            round(
                CASE
                    WHEN ma.holding_days < 30 THEN ma.absolute_return
                    WHEN ma.holding_days <= 365 AND ma.holding_days > 0 THEN ma.absolute_return * 365.0::double precision / ma.holding_days::double precision
                    ELSE ma.snapshot_cagr
                END::numeric, 2)::double precision AS annualised_cagr,
                CASE
                    WHEN ma.tx_count >= 1 THEN
                    CASE
                        WHEN ma.holding_days < 30 THEN round(ma.absolute_return::numeric, 2)::double precision
                        ELSE portfolio.calc_xirr(ma.raw_amounts || ARRAY[ma.current_value], ma.raw_dates || ARRAY[ma.as_of_parsed])
                    END
                    ELSE round(ma.snapshot_cagr::numeric, 2)::double precision
                END AS portfolio_xirr,
                CASE
                    WHEN ma.tx_count >= 1 AND ma.start_bench_nav > 0::double precision AND ma.end_bench_nav > 0::double precision THEN round(
                    CASE
                        WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) < 30 THEN (ma.end_bench_nav - ma.start_bench_nav) / ma.start_bench_nav * 100.0::double precision
                        WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) <= 365 THEN (ma.end_bench_nav - ma.start_bench_nav) / ma.start_bench_nav * 100.0::double precision * 365.0::double precision / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)::double precision
                        ELSE (power(ma.end_bench_nav / ma.start_bench_nav, (365.25 / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)::numeric)::double precision) - 1.0::double precision) * 100.0::double precision
                    END::numeric, 2)::double precision
                    ELSE NULL::double precision
                END AS benchmark_cagr,
                CASE
                    WHEN ma.tx_count >= 1 AND ma.total_bench_units > 0::double precision AND ma.end_bench_nav > 0::double precision THEN portfolio.calc_xirr(ma.raw_amounts || ARRAY[ma.total_bench_units * ma.end_bench_nav], ma.raw_dates || ARRAY[ma.as_of_parsed])
                    ELSE NULL::double precision
                END AS benchmark_xirr,
            ma.current_nav
           FROM mf_agg ma
        ), z_base AS (
         SELECT zh.id AS zh_id,
            zh.report_id,
            zr.member_id,
            zh.scheme_id,
            COALESCE(zs.scheme_code_api, ''::text) AS scheme_code,
            COALESCE(zs.holding_type, 'stock'::text) AS holding_type,
            zr.as_of_date,
                CASE
                    WHEN zr.as_of_date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN zr.as_of_date::date
                    ELSE to_date(zr.as_of_date, 'DD-MM-YYYY'::text)
                END AS as_of_parsed,
            zh.average_price,
            zh.current_price,
            zh.invested_value,
            zh.current_value,
            zh.unrealized_pnl AS gain,
            zh.unrealized_pnl_pct AS absolute_return
           FROM portfolio.zerodha_holdings zh
             JOIN portfolio.zerodha_reports zr ON zr.id = zh.report_id
             JOIN portfolio.zerodha_schemes zs ON zs.id = zh.scheme_id
          WHERE zh.current_value > 0::double precision
        ), z_synth AS (
         SELECT zb.zh_id,
            zb.report_id,
            zb.member_id,
            zb.scheme_id,
            zb.scheme_code,
            zb.holding_type,
            zb.as_of_date,
            zb.as_of_parsed,
            zb.average_price,
            zb.current_price,
            zb.invested_value,
            zb.current_value,
            zb.gain,
            zb.absolute_return,
            COALESCE(( SELECT
                        CASE
                            WHEN znh.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN znh.date::date
                            ELSE to_date(znh.date, 'DD-MM-YYYY'::text)
                        END AS to_date
                   FROM portfolio.zerodha_scheme_nav_history znh
                  WHERE znh.scheme_code = zb.scheme_code AND znh.nav > 0::double precision AND
                        CASE
                            WHEN znh.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN znh.date::date
                            ELSE to_date(znh.date, 'DD-MM-YYYY'::text)
                        END <= zb.as_of_parsed
                  ORDER BY (abs(znh.nav - zb.average_price)), (
                        CASE
                            WHEN znh.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN znh.date::date
                            ELSE to_date(znh.date, 'DD-MM-YYYY'::text)
                        END) DESC
                 LIMIT 1), zb.as_of_parsed) AS entry_date
           FROM z_base zb
        ), z_txs AS (
         SELECT zb.zh_id,
                CASE
                    WHEN upper(COALESCE(zt.type, ''::text)) = ANY (ARRAY['BUY'::text, 'PURCHASE'::text, 'SIP'::text, 'ALLOT'::text]) THEN - abs(zt.amount + COALESCE(zt.stamp_duty, 0::double precision))
                    ELSE abs(zt.amount - COALESCE(zt.stamp_duty, 0::double precision))
                END AS cf_amount,
                CASE
                    WHEN zt.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN zt.date::date
                    ELSE to_date(zt.date, 'DD-MM-YYYY'::text)
                END AS cf_date
           FROM z_base zb
             JOIN portfolio.zerodha_transactions zt ON zt.scheme_id = zb.scheme_id AND (zb.member_id IS NULL OR zt.member_id = zb.member_id)
          WHERE
                CASE
                    WHEN zt.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN zt.date::date
                    ELSE to_date(zt.date, 'DD-MM-YYYY'::text)
                END <= zb.as_of_parsed
        ), z_agg AS (
         SELECT zs.zh_id,
            zs.report_id,
            zs.member_id,
            zs.scheme_id,
            zs.scheme_code,
            zs.holding_type,
            zs.as_of_date,
            zs.as_of_parsed,
            zs.average_price,
            zs.current_price,
            zs.invested_value,
            zs.current_value,
            zs.gain,
            zs.absolute_return,
            zs.entry_date,
            count(zt.cf_date)::integer AS tx_count,
            min(zt.cf_date) AS first_tx_date,
            array_agg(zt.cf_amount ORDER BY zt.cf_date) AS raw_amounts,
            array_agg(zt.cf_date ORDER BY zt.cf_date) AS raw_dates,
            ( SELECT b.nav
                   FROM bench_nav b
                  WHERE b.benchmark_code = '120716'::text AND b.parsed_date <= zs.as_of_parsed
                  ORDER BY b.parsed_date DESC
                 LIMIT 1) AS end_bench_nav,
            ( SELECT b.nav
                   FROM bench_nav b
                  WHERE b.benchmark_code = '120716'::text AND b.parsed_date <= COALESCE(min(zt.cf_date), zs.entry_date)
                  ORDER BY b.parsed_date DESC
                 LIMIT 1) AS start_bench_nav
           FROM z_synth zs
             LEFT JOIN z_txs zt ON zt.zh_id = zs.zh_id
          GROUP BY zs.zh_id, zs.report_id, zs.member_id, zs.scheme_id, zs.scheme_code, zs.holding_type, zs.as_of_date, zs.as_of_parsed, zs.average_price, zs.current_price, zs.invested_value, zs.current_value, zs.gain, zs.absolute_return, zs.entry_date
        ), z_calc AS (
         SELECT 'zerodha'::text AS source,
            za.report_id,
            'zh:'::text || za.zh_id::text AS holding_key,
            za.member_id,
            za.scheme_id,
            za.scheme_code,
            NULL::text AS folio_no,
            za.holding_type,
            '120716'::text AS benchmark_code,
            za.as_of_date,
            za.invested_value,
            za.current_value,
            za.gain,
            za.absolute_return,
            GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date)) AS holding_days,
                CASE
                    WHEN za.invested_value > 0::double precision AND za.current_value > 0::double precision THEN round(
                    CASE
                        WHEN GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date)) < 30 THEN za.absolute_return
                        ELSE (power(za.current_value / za.invested_value, (365.25 / GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date))::numeric)::double precision) - 1.0::double precision) * 100.0::double precision
                    END::numeric, 2)::double precision
                    ELSE 0::double precision
                END AS annualised_cagr,
                CASE
                    WHEN za.tx_count >= 1 THEN portfolio.calc_xirr(za.raw_amounts || ARRAY[za.current_value], za.raw_dates || ARRAY[za.as_of_parsed])
                    WHEN za.invested_value > 0::double precision AND za.current_value > 0::double precision AND GREATEST(1, za.as_of_parsed - za.entry_date) >= 30 THEN round(((power(za.current_value / za.invested_value, (365.25 / GREATEST(1, za.as_of_parsed - za.entry_date)::numeric)::double precision) - 1.0::double precision) * 100.0::double precision)::numeric, 2)::double precision
                    ELSE round(za.absolute_return::numeric, 2)::double precision
                END AS portfolio_xirr,
                CASE
                    WHEN za.start_bench_nav > 0::double precision AND za.end_bench_nav > 0::double precision THEN round(
                    CASE
                        WHEN GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date)) < 30 THEN (za.end_bench_nav - za.start_bench_nav) / za.start_bench_nav * 100.0::double precision
                        ELSE (power(za.end_bench_nav / za.start_bench_nav, (365.25 / GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date))::numeric)::double precision) - 1.0::double precision) * 100.0::double precision
                    END::numeric, 2)::double precision
                    ELSE NULL::double precision
                END AS benchmark_cagr,
                CASE
                    WHEN za.start_bench_nav > 0::double precision AND za.end_bench_nav > 0::double precision THEN round(
                    CASE
                        WHEN GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date)) < 30 THEN (za.end_bench_nav - za.start_bench_nav) / za.start_bench_nav * 100.0::double precision
                        ELSE (power(za.end_bench_nav / za.start_bench_nav, (365.25 / GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date))::numeric)::double precision) - 1.0::double precision) * 100.0::double precision
                    END::numeric, 2)::double precision
                    ELSE NULL::double precision
                END AS benchmark_xirr,
            za.current_price AS current_nav
           FROM z_agg za
        ), m_base AS (
         SELECT mh.id AS mh_id,
            mh.report_id,
            mh.scheme_id,
            COALESCE(ms.scheme_code_api, ''::text) AS scheme_code,
            COALESCE(ms.holding_type, 'stock'::text) AS holding_type,
            mr.as_of_date,
                CASE
                    WHEN mr.as_of_date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN mr.as_of_date::date
                    ELSE to_date(mr.as_of_date, 'DD-MM-YYYY'::text)
                END AS as_of_parsed,
            mh.average_price,
            mh.current_price,
            mh.invested_value,
            mh.current_value,
            mh.unrealized_pnl AS gain,
            mh.unrealized_pnl_pct AS absolute_return
           FROM portfolio.msfl_holdings mh
             JOIN portfolio.msfl_reports mr ON mr.id = mh.report_id
             JOIN portfolio.msfl_schemes ms ON ms.id = mh.scheme_id
          WHERE mh.current_value > 0::double precision
        ), m_synth AS (
         SELECT mb.mh_id,
            mb.report_id,
            mb.scheme_id,
            mb.scheme_code,
            mb.holding_type,
            mb.as_of_date,
            mb.as_of_parsed,
            mb.average_price,
            mb.current_price,
            mb.invested_value,
            mb.current_value,
            mb.gain,
            mb.absolute_return,
            COALESCE(( SELECT
                        CASE
                            WHEN mnh.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN mnh.date::date
                            ELSE to_date(mnh.date, 'DD-MM-YYYY'::text)
                        END AS to_date
                   FROM portfolio.msfl_scheme_nav_history mnh
                  WHERE mnh.scheme_code = mb.scheme_code AND mnh.nav > 0::double precision AND
                        CASE
                            WHEN mnh.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN mnh.date::date
                            ELSE to_date(mnh.date, 'DD-MM-YYYY'::text)
                        END <= mb.as_of_parsed
                  ORDER BY (abs(mnh.nav - mb.average_price)), (
                        CASE
                            WHEN mnh.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN mnh.date::date
                            ELSE to_date(mnh.date, 'DD-MM-YYYY'::text)
                        END) DESC
                 LIMIT 1), mb.as_of_parsed) AS entry_date,
            ( SELECT b.nav
                   FROM bench_nav b
                  WHERE b.benchmark_code = '120716'::text AND b.parsed_date <= mb.as_of_parsed
                  ORDER BY b.parsed_date DESC
                 LIMIT 1) AS end_bench_nav
           FROM m_base mb
        ), m_with_bench AS (
         SELECT ms.mh_id,
            ms.report_id,
            ms.scheme_id,
            ms.scheme_code,
            ms.holding_type,
            ms.as_of_date,
            ms.as_of_parsed,
            ms.average_price,
            ms.current_price,
            ms.invested_value,
            ms.current_value,
            ms.gain,
            ms.absolute_return,
            ms.entry_date,
            ms.end_bench_nav,
            ( SELECT b.nav
                   FROM bench_nav b
                  WHERE b.benchmark_code = '120716'::text AND b.parsed_date <= ms.entry_date
                  ORDER BY b.parsed_date DESC
                 LIMIT 1) AS start_bench_nav
           FROM m_synth ms
        ), m_calc AS (
         SELECT 'msfl'::text AS source,
            mw.report_id,
            'mh:'::text || mw.mh_id::text AS holding_key,
            NULL::integer AS member_id,
            mw.scheme_id,
            mw.scheme_code,
            NULL::text AS folio_no,
            mw.holding_type,
            '120716'::text AS benchmark_code,
            mw.as_of_date,
            mw.invested_value,
            mw.current_value,
            mw.gain,
            mw.absolute_return,
            GREATEST(1, mw.as_of_parsed - mw.entry_date) AS holding_days,
                CASE
                    WHEN mw.invested_value > 0::double precision AND mw.current_value > 0::double precision AND GREATEST(1, mw.as_of_parsed - mw.entry_date) >= 30 THEN round(((power(mw.current_value / mw.invested_value, (365.25 / GREATEST(1, mw.as_of_parsed - mw.entry_date)::numeric)::double precision) - 1.0::double precision) * 100.0::double precision)::numeric, 2)::double precision
                    ELSE round(mw.absolute_return::numeric, 2)::double precision
                END AS annualised_cagr,
                CASE
                    WHEN mw.invested_value > 0::double precision AND mw.current_value > 0::double precision AND GREATEST(1, mw.as_of_parsed - mw.entry_date) >= 30 THEN round(((power(mw.current_value / mw.invested_value, (365.25 / GREATEST(1, mw.as_of_parsed - mw.entry_date)::numeric)::double precision) - 1.0::double precision) * 100.0::double precision)::numeric, 2)::double precision
                    ELSE round(mw.absolute_return::numeric, 2)::double precision
                END AS portfolio_xirr,
                CASE
                    WHEN mw.start_bench_nav > 0::double precision AND mw.end_bench_nav > 0::double precision THEN round(
                    CASE
                        WHEN GREATEST(1, mw.as_of_parsed - mw.entry_date) < 30 THEN (mw.end_bench_nav - mw.start_bench_nav) / mw.start_bench_nav * 100.0::double precision
                        ELSE (power(mw.end_bench_nav / mw.start_bench_nav, (365.25 / GREATEST(1, mw.as_of_parsed - mw.entry_date)::numeric)::double precision) - 1.0::double precision) * 100.0::double precision
                    END::numeric, 2)::double precision
                    ELSE NULL::double precision
                END AS benchmark_cagr,
                CASE
                    WHEN mw.start_bench_nav > 0::double precision AND mw.end_bench_nav > 0::double precision THEN round(
                    CASE
                        WHEN GREATEST(1, mw.as_of_parsed - mw.entry_date) < 30 THEN (mw.end_bench_nav - mw.start_bench_nav) / mw.start_bench_nav * 100.0::double precision
                        ELSE (power(mw.end_bench_nav / mw.start_bench_nav, (365.25 / GREATEST(1, mw.as_of_parsed - mw.entry_date)::numeric)::double precision) - 1.0::double precision) * 100.0::double precision
                    END::numeric, 2)::double precision
                    ELSE NULL::double precision
                END AS benchmark_xirr,
            mw.current_price AS current_nav
           FROM m_with_bench mw
        ), wb_calc AS (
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
        ), all_rows AS (
         SELECT mf_calc.source,
            mf_calc.report_id,
            mf_calc.holding_key,
            mf_calc.member_id,
            mf_calc.scheme_id,
            mf_calc.scheme_code,
            mf_calc.folio_no,
            mf_calc.holding_type,
            mf_calc.benchmark_code,
            mf_calc.as_of_date,
            mf_calc.invested_value,
            mf_calc.current_value,
            mf_calc.gain,
            mf_calc.absolute_return,
            mf_calc.holding_days,
            mf_calc.annualised_cagr,
            mf_calc.portfolio_xirr,
            mf_calc.benchmark_cagr,
            mf_calc.benchmark_xirr,
            mf_calc.current_nav
           FROM mf_calc
        UNION ALL
         SELECT z_calc.source,
            z_calc.report_id,
            z_calc.holding_key,
            z_calc.member_id,
            z_calc.scheme_id,
            z_calc.scheme_code,
            z_calc.folio_no,
            z_calc.holding_type,
            z_calc.benchmark_code,
            z_calc.as_of_date,
            z_calc.invested_value,
            z_calc.current_value,
            z_calc.gain,
            z_calc.absolute_return,
            z_calc.holding_days,
            z_calc.annualised_cagr,
            z_calc.portfolio_xirr,
            z_calc.benchmark_cagr,
            z_calc.benchmark_xirr,
            z_calc.current_nav
           FROM z_calc
        UNION ALL
         SELECT m_calc.source,
            m_calc.report_id,
            m_calc.holding_key,
            m_calc.member_id,
            m_calc.scheme_id,
            m_calc.scheme_code,
            m_calc.folio_no,
            m_calc.holding_type,
            m_calc.benchmark_code,
            m_calc.as_of_date,
            m_calc.invested_value,
            m_calc.current_value,
            m_calc.gain,
            m_calc.absolute_return,
            m_calc.holding_days,
            m_calc.annualised_cagr,
            m_calc.portfolio_xirr,
            m_calc.benchmark_cagr,
            m_calc.benchmark_xirr,
            m_calc.current_nav
           FROM m_calc
        UNION ALL
         SELECT wb_calc.source,
            wb_calc.report_id,
            wb_calc.holding_key,
            wb_calc.member_id,
            wb_calc.scheme_id,
            wb_calc.scheme_code,
            wb_calc.folio_no,
            wb_calc.holding_type,
            wb_calc.benchmark_code,
            wb_calc.as_of_date,
            wb_calc.invested_value,
            wb_calc.current_value,
            wb_calc.gain,
            wb_calc.absolute_return,
            wb_calc.holding_days,
            wb_calc.annualised_cagr,
            wb_calc.portfolio_xirr,
            wb_calc.benchmark_cagr,
            wb_calc.benchmark_xirr,
            wb_calc.current_nav
           FROM wb_calc
        )
 SELECT ar.source,
    ar.report_id,
    ar.holding_key,
    ar.member_id,
    ar.scheme_id,
    ar.scheme_code,
    ar.folio_no,
    ar.holding_type,
    ar.benchmark_code,
    ar.as_of_date,
    ar.invested_value,
    ar.current_value,
    ar.gain,
    ar.absolute_return,
    ar.holding_days,
    ar.annualised_cagr,
    ar.portfolio_xirr,
    ar.benchmark_cagr,
    ar.benchmark_xirr,
    round(COALESCE(ar.portfolio_xirr - COALESCE(ar.benchmark_xirr, 0::double precision), 0::double precision)::numeric, 2)::double precision AS alpha,
    r52.ath_nav,
    r52.ath_date,
        CASE
            WHEN r52.ath_nav > 0::double precision AND ar.current_nav > 0::double precision THEN round(((ar.current_nav - r52.ath_nav) / r52.ath_nav * 100.0::double precision)::numeric, 2)::double precision
            ELSE NULL::double precision
        END AS ath_correction_pct,
    r52.high_52w_nav,
    r52.low_52w_nav
   FROM all_rows ar
     LEFT JOIN portfolio.mv_all_52w_range r52 ON r52.source = ar.source AND r52.scheme_code = ar.scheme_code
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_tax_harvesting_lots" AS (
WITH all_tx AS (
         SELECT 'mf'::text AS source,
            t.id AS tx_id,
            COALESCE(t.member_id, 0) AS member_id,
            COALESCE(fm.name, 'Unknown'::text) AS member_name,
            COALESCE(t.scheme_id, 0) AS scheme_id,
            COALESCE(s.name, ''::text) AS scheme_name,
            COALESCE(s.scheme_code_api, ''::text) AS scheme_code,
            COALESCE(s.category, ''::text) AS category,
            COALESCE(t.folio_no, ''::text) AS folio_no,
                CASE
                    WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN t.date::date
                    ELSE to_date(t.date, 'DD-MM-YYYY'::text)
                END AS tx_date,
                CASE
                    WHEN (upper(COALESCE(t.type, ''::text)) = ANY (ARRAY['BUY'::text, 'PURCHASE'::text, 'SIP'::text, 'SWITCH IN'::text, 'SWITCH_IN'::text, 'ADD'::text, 'ADDITIONAL PURCHASE'::text, 'DIVIDEND REINVEST'::text])) OR upper(COALESCE(t.transaction_type, ''::text)) ~ '(PURCHASE|SIP|SWITCH IN|BUY|REINVEST|ALLOT)'::text THEN true
                    ELSE false
                END AS is_buy,
            t.units,
            t.nav AS buy_nav,
            t.amount + COALESCE(t.stamp_duty, 0::double precision) AS gross_amount
           FROM portfolio.transactions t
             LEFT JOIN portfolio.schemes s ON s.id = t.scheme_id
             LEFT JOIN portfolio.family_members fm ON fm.id = t.member_id
          WHERE t.units > 0::double precision
        UNION ALL
         SELECT 'zerodha'::text AS source,
            zt.id AS tx_id,
            COALESCE(zt.member_id, 0) AS member_id,
            COALESCE(fm.name, 'Unknown'::text) AS member_name,
            COALESCE(zt.scheme_id, 0) AS scheme_id,
            COALESCE(zs.name, ''::text) AS scheme_name,
            COALESCE(zs.scheme_code_api, ''::text) AS scheme_code,
            COALESCE(zs.category, ''::text) AS category,
            COALESCE(zt.folio_no, ''::text) AS folio_no,
                CASE
                    WHEN zt.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN zt.date::date
                    ELSE to_date(zt.date, 'DD-MM-YYYY'::text)
                END AS tx_date,
                CASE
                    WHEN upper(COALESCE(zt.type, ''::text)) = ANY (ARRAY['BUY'::text, 'PURCHASE'::text, 'SIP'::text, 'ALLOT'::text]) THEN true
                    ELSE false
                END AS is_buy,
            zt.units,
            zt.nav AS buy_nav,
            zt.amount + COALESCE(zt.stamp_duty, 0::double precision) AS gross_amount
           FROM portfolio.zerodha_transactions zt
             LEFT JOIN portfolio.zerodha_schemes zs ON zs.id = zt.scheme_id
             LEFT JOIN portfolio.family_members fm ON fm.id = zt.member_id
          WHERE zt.units > 0::double precision
        ), sells AS (
         SELECT all_tx.source,
            all_tx.member_id,
            all_tx.scheme_id,
            all_tx.folio_no,
            sum(all_tx.units) AS total_sold_units
           FROM all_tx
          WHERE NOT all_tx.is_buy
          GROUP BY all_tx.source, all_tx.member_id, all_tx.scheme_id, all_tx.folio_no
        ), buys_fifo AS (
         SELECT b.source,
            b.tx_id,
            b.member_id,
            b.member_name,
            b.scheme_id,
            b.scheme_name,
            b.scheme_code,
            b.category,
            b.folio_no,
            b.tx_date,
            b.is_buy,
            b.units,
            b.buy_nav,
            b.gross_amount,
            sum(b.units) OVER (PARTITION BY b.source, b.member_id, b.scheme_id, b.folio_no ORDER BY b.tx_date, b.tx_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cum_buy_units,
            COALESCE(s.total_sold_units, 0::double precision) AS total_sold_units
           FROM all_tx b
             LEFT JOIN sells s ON s.source = b.source AND s.member_id = b.member_id AND s.scheme_id = b.scheme_id AND s.folio_no = b.folio_no
          WHERE b.is_buy
        ), remaining AS (
         SELECT bf.source,
            bf.tx_id,
            bf.member_id,
            bf.member_name,
            bf.scheme_id,
            bf.scheme_name,
            bf.scheme_code,
            bf.category,
            bf.folio_no,
            bf.tx_date,
            bf.is_buy,
            bf.units,
            bf.buy_nav,
            bf.gross_amount,
            bf.cum_buy_units,
            bf.total_sold_units,
            GREATEST(0::double precision, LEAST(bf.units, bf.cum_buy_units - bf.total_sold_units)) AS remaining_units
           FROM buys_fifo bf
        )
 SELECT r.source,
    r.tx_id,
    r.member_id,
    r.member_name,
    r.scheme_id,
    r.scheme_name,
    r.scheme_code,
    r.category,
    r.folio_no,
    r.tx_date::text AS tx_date,
    GREATEST(0, CURRENT_DATE - r.tx_date) AS holding_days,
    round(r.units::numeric, 4)::double precision AS original_units,
    round(r.remaining_units::numeric, 4)::double precision AS remaining_units,
    round(r.buy_nav::numeric, 4)::double precision AS buy_nav,
    COALESCE(ln.latest_nav, r.buy_nav) AS current_nav,
    round((r.remaining_units * r.buy_nav)::numeric, 2)::double precision AS cost_value,
    round((r.remaining_units * COALESCE(ln.latest_nav, r.buy_nav))::numeric, 2)::double precision AS current_value,
    round((r.remaining_units * COALESCE(ln.latest_nav, r.buy_nav) - r.remaining_units * r.buy_nav)::numeric, 2)::double precision AS unrealized_gain,
        CASE
            WHEN lower(r.category) ~ '(debt|liquid|overnight|gilt|money market|ultra short|short duration|corporate bond)'::text THEN
            CASE
                WHEN (CURRENT_DATE - r.tx_date) >= 730 THEN 'LTCG'::text
                ELSE 'STCG'::text
            END
            ELSE
            CASE
                WHEN (CURRENT_DATE - r.tx_date) >= 365 THEN 'LTCG'::text
                ELSE 'STCG'::text
            END
        END AS tax_type
   FROM remaining r
     LEFT JOIN portfolio.mv_all_latest_nav ln ON ln.source = r.source AND ln.scheme_code = r.scheme_code
  WHERE r.remaining_units > 0.0001::double precision
  );
--> statement-breakpoint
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
  );
--> statement-breakpoint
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
  );
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_switch_advisor" AS (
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
  );
--> statement-breakpoint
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
  );
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_52w_range_source_code_uq" ON "portfolio"."mv_all_52w_range" USING btree ("source", "scheme_code");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_latest_nav_source_code_uq" ON "portfolio"."mv_all_latest_nav" USING btree ("source", "scheme_code");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_rolling_summary_uq" ON "portfolio"."mv_all_rolling_summary" USING btree ("source", "scheme_code", "horizon");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_yoy_returns_uq" ON "portfolio"."mv_all_yoy_returns" USING btree ("source", "scheme_code", "mode", "year_label");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_yoy_returns_covering_idx" ON "portfolio"."mv_all_yoy_returns" USING btree ("source", "scheme_code", "mode", "year_label") INCLUDE ("start_nav", "end_nav", "return_pct");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_rolling_series_uq" ON "portfolio"."mv_all_rolling_series" USING btree ("source", "scheme_code", "horizon", "end_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_rolling_series_covering_idx" ON "portfolio"."mv_all_rolling_series" USING btree ("source", "scheme_code", "horizon", "end_date") INCLUDE ("end_nav", "start_nav", "rolling_cagr");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_allocation_breakdown_uq" ON "portfolio"."mv_all_allocation_breakdown" USING btree ("source", "report_id", "dimension", "bucket_name");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_allocation_breakdown_report_sort_idx" ON "portfolio"."mv_all_allocation_breakdown" USING btree ("source", "report_id", "current_value" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_allocation_breakdown_sort_idx" ON "portfolio"."mv_all_allocation_breakdown" USING btree ("source", "report_id", "dimension", "current_value" DESC);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_audit_reconciliation_uq" ON "portfolio"."mv_all_audit_reconciliation" USING btree ("source", "report_id", "member_id", "scheme_id", "folio_no");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_audit_reconciliation_mismatch_idx" ON "portfolio"."mv_all_audit_reconciliation" USING btree ("source", "report_id") WHERE ("status" <> 'MATCHED'::text);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_trailing_returns_source_code_uq" ON "portfolio"."mv_all_trailing_returns" USING btree ("source", "scheme_code");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_advanced_ratios_source_code_uq" ON "portfolio"."mv_all_advanced_ratios" USING btree ("source", "scheme_code");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_fy_performance_uq" ON "portfolio"."mv_all_fy_performance" USING btree ("source", "fy_label");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_holdings_metrics_uq" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source", "report_id", "holding_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_holdings_metrics_scheme_idx" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source", "scheme_code", "report_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_holdings_metrics_source_report_idx" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source", "report_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_tax_harvesting_lots_uq" ON "portfolio"."mv_all_tax_harvesting_lots" USING btree ("source", "tx_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_tax_harvesting_lots_lookup_idx" ON "portfolio"."mv_all_tax_harvesting_lots" USING btree ("source", "member_id", "scheme_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_portfolio_summary_uq" ON "portfolio"."mv_all_portfolio_summary" USING btree ("source", "report_id", "member_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_portfolio_summary_timeline_idx" ON "portfolio"."mv_all_portfolio_summary" USING btree ("source", "member_id", "report_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_portfolio_risk_metrics_uq" ON "portfolio"."mv_all_portfolio_risk_metrics" USING btree ("source", "report_id", "segment");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_switch_advisor_uq" ON "portfolio"."mv_all_switch_advisor" USING btree ("source", "report_id", "scheme_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_switch_advisor_sort_idx" ON "portfolio"."mv_all_switch_advisor" USING btree ("source", "report_id", "current_value" DESC);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_nifty_trajectory_uq" ON "portfolio"."mv_all_nifty_trajectory" USING btree ("source", "point_date");
