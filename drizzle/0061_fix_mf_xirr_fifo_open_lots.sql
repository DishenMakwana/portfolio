-- 0061: Align MF XIRR (holding, member, grand total) with Excel FIFO open-lot valuation methodology
-- - Fixes portfolio.calc_xirr bisection fallback to match src/lib/xirr.ts (CAGR when bracket signs match)
-- - Uses snapshot r.as_of_date + hs.current_value in mv_mf_holdings_metrics (no live NAV override)
-- - Checks SELL before BUY in transaction classification (matching src/helpers/transactions.ts)
-- - Computes set-based FIFO remaining open lots (prorating amount + stamp_duty) for active holdings only
-- - Excludes closed/sold schemes and inactive members (e.g. member #12) from mv_all_portfolio_summary

CREATE OR REPLACE FUNCTION portfolio.calc_xirr(
  amounts double precision[],
  dates date[]
) RETURNS double precision
LANGUAGE plpgsql
IMMUTABLE
AS $fn$
DECLARE
  n integer := COALESCE(array_length(amounts, 1), 0);
  has_pos boolean := false;
  has_neg boolean := false;
  d0 date;
  d_last date;
  span_days integer;
  total_out double precision := 0;
  total_in double precision := 0;
  r double precision := 0.1;
  next_r double precision;
  npv double precision;
  dnpv double precision;
  exp_val double precision;
  lo double precision := -0.99;
  hi double precision := 10.0;
  mid double precision;
  f_lo double precision;
  f_hi double precision;
  f_mid double precision;
  abs_ret double precision;
  i integer;
  j integer;
BEGIN
  IF n < 2 OR n <> COALESCE(array_length(dates, 1), 0) THEN
    RETURN 0;
  END IF;

  d0 := dates[1];
  d_last := dates[1];
  FOR i IN 1..n LOOP
    IF amounts[i] > 0 THEN
      has_pos := true;
      total_in := total_in + amounts[i];
    ELSIF amounts[i] < 0 THEN
      has_neg := true;
      total_out := total_out + ABS(amounts[i]);
    END IF;
    IF dates[i] < d0 THEN d0 := dates[i]; END IF;
    IF dates[i] > d_last THEN d_last := dates[i]; END IF;
  END LOOP;

  IF NOT has_pos OR NOT has_neg THEN
    RETURN 0;
  END IF;

  span_days := GREATEST(1, (d_last - d0));
  IF span_days < 30 THEN
    IF total_out > 0 THEN
      RETURN ROUND((((total_in - total_out) / total_out) * 100.0)::numeric, 2)::double precision;
    END IF;
    RETURN 0;
  END IF;

  FOR j IN 1..150 LOOP
    npv := 0;
    dnpv := 0;
    FOR i IN 1..n LOOP
      exp_val := (dates[i] - d0)::double precision / 365.0;
      IF (1.0 + r) <= 0 THEN
        r := -0.98;
      END IF;
      npv := npv + amounts[i] / POWER(1.0 + r, exp_val);
      dnpv := dnpv - (exp_val * amounts[i]) / POWER(1.0 + r, exp_val + 1.0);
    END LOOP;

    IF ABS(dnpv) < 1e-12 THEN
      EXIT;
    END IF;

    next_r := r - (npv / dnpv);
    IF ABS(next_r - r) < 1e-6 THEN
      IF next_r < -0.99 THEN RETURN -99; END IF;
      RETURN ROUND((next_r * 100.0)::numeric, 2)::double precision;
    END IF;

    r := GREATEST(-0.989, LEAST(100.0, next_r));
  END LOOP;

  -- Bisection fallback
  f_lo := 0;
  f_hi := 0;
  FOR i IN 1..n LOOP
    exp_val := (dates[i] - d0)::double precision / 365.0;
    f_lo := f_lo + amounts[i] / POWER(1.0 + lo, exp_val);
    f_hi := f_hi + amounts[i] / POWER(1.0 + hi, exp_val);
  END LOOP;

  IF f_lo * f_hi > 0 THEN
    IF total_out > 0 AND total_in > 0 THEN
      abs_ret := ((total_in - total_out) / total_out) * 100.0;
      IF span_days < 30 THEN
        RETURN ROUND(abs_ret::numeric, 2)::double precision;
      ELSIF span_days <= 365 THEN
        RETURN ROUND(((abs_ret * 365.0) / span_days)::numeric, 2)::double precision;
      ELSE
        RETURN ROUND(((POWER(total_in / total_out, 365.0 / span_days) - 1.0) * 100.0)::numeric, 2)::double precision;
      END IF;
    END IF;
    RETURN 0;
  END IF;

  FOR j IN 1..100 LOOP
    mid := (lo + hi) / 2.0;
    f_mid := 0;
    FOR i IN 1..n LOOP
      exp_val := (dates[i] - d0)::double precision / 365.0;
      f_mid := f_mid + amounts[i] / POWER(1.0 + mid, exp_val);
    END LOOP;
    IF ABS(f_mid) < 1e-5 OR (hi - lo) < 1e-6 THEN
      RETURN ROUND((mid * 100.0)::numeric, 2)::double precision;
    END IF;
    IF (f_lo * f_mid) < 0 THEN
      hi := mid;
    ELSE
      lo := mid;
      f_lo := f_mid;
    END IF;
  END LOOP;

  RETURN ROUND((mid * 100.0)::numeric, 2)::double precision;
EXCEPTION WHEN OTHERS THEN
  RETURN 0;
END;
$fn$;--> statement-breakpoint

DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_all_nifty_trajectory" CASCADE;--> statement-breakpoint
DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_all_portfolio_risk_metrics" CASCADE;--> statement-breakpoint
DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_all_portfolio_summary" CASCADE;--> statement-breakpoint
DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_all_switch_advisor" CASCADE;--> statement-breakpoint
DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_all_holdings_metrics" CASCADE;--> statement-breakpoint
DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_mf_holdings_metrics" CASCADE;--> statement-breakpoint

CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_mf_holdings_metrics" AS (
WITH bench_nav AS (
  SELECT
    benchmark_nav_history.benchmark_code,
    benchmark_nav_history.nav,
    CASE
      WHEN benchmark_nav_history.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN benchmark_nav_history.date::date
      ELSE to_date(benchmark_nav_history.date, 'DD-MM-YYYY'::text)
    END AS parsed_date
  FROM portfolio.benchmark_nav_history
  WHERE benchmark_nav_history.nav > 0::double precision
), bench_earliest AS (
  SELECT DISTINCT ON (bench_nav.benchmark_code)
    bench_nav.benchmark_code,
    bench_nav.nav AS earliest_nav
  FROM bench_nav
  ORDER BY bench_nav.benchmark_code, bench_nav.parsed_date
), mf_base AS (
  SELECT
    hs.id AS hs_id,
    hs.report_id,
    hs.member_id,
    hs.scheme_id,
    COALESCE(s.scheme_code_api, ''::text) AS scheme_code,
    hs.folio_no,
    regexp_replace(upper(COALESCE(hs.folio_no, ''::text)), '[^A-Z0-9]', '', 'g') AS clean_folio,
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
    COALESCE(
      (SELECT br.benchmark_code
       FROM portfolio.benchmark_rules br
       WHERE (br.scheme_name_pattern IS NOT NULL AND br.scheme_name_pattern <> ''::text AND s.name ~* br.scheme_name_pattern)
          OR (br.category_pattern IS NOT NULL AND br.category_pattern <> ''::text AND s.category ~* br.category_pattern)
       ORDER BY br.priority DESC, br.id
       LIMIT 1),
      '120716'::text
    ) AS benchmark_code
  FROM portfolio.holdings_snapshot hs
    JOIN portfolio.reports r ON r.id = hs.report_id
    JOIN portfolio.schemes s ON s.id = hs.scheme_id
  WHERE hs.current_value > 0::double precision
), mf_txs_raw AS (
  SELECT
    mb.hs_id,
    mb.benchmark_code,
    t.id AS tx_id,
    CASE
      WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN t.date::date
      ELSE to_date(t.date, 'DD-MM-YYYY'::text)
    END AS cf_date,
    CASE
      WHEN upper(COALESCE(t.transaction_type, t.type, ''::text)) ~ '(SELL|REDEMPTION|SWITCH OUT|SWITCH_OUT|SWOUT|SWP|STP OUT|STP_OUT|STPOUT|TRANSFER OUT|TRANSFER_OUT|SYSTEMATIC TRANSFER OUT|SYSTEMATIC_TRANSFER_OUT|TRANS OUT|TOUT)'::text
        OR upper(COALESCE(t.type, ''::text)) = ANY (ARRAY['SELL'::text, 'REDEMPTION'::text])
      THEN true
      ELSE false
    END AS is_sell,
    abs(COALESCE(t.units, 0::double precision)) AS tx_units,
    CASE
      WHEN abs(COALESCE(t.amount, 0::double precision)) > 0::double precision THEN abs(t.amount)
      ELSE abs(COALESCE(t.units, 0::double precision) * COALESCE(t.nav, 0::double precision))
    END + abs(COALESCE(t.stamp_duty, 0::double precision)) AS gross_cost,
    (
      mb.clean_folio = ''::text
      OR regexp_replace(upper(COALESCE(t.folio_no, ''::text)), '[^A-Z0-9]', '', 'g') = ''::text
      OR regexp_replace(upper(COALESCE(t.folio_no, ''::text)), '[^A-Z0-9]', '', 'g') = mb.clean_folio
      OR POSITION(regexp_replace(upper(COALESCE(t.folio_no, ''::text)), '[^A-Z0-9]', '', 'g') IN mb.clean_folio) > 0
      OR POSITION(mb.clean_folio IN regexp_replace(upper(COALESCE(t.folio_no, ''::text)), '[^A-Z0-9]', '', 'g')) > 0
    ) AS folio_matched
  FROM mf_base mb
    JOIN portfolio.transactions t ON t.member_id = mb.member_id AND t.scheme_id = mb.scheme_id
  WHERE
    CASE
      WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN t.date::date
      ELSE to_date(t.date, 'DD-MM-YYYY'::text)
    END <= mb.as_of_parsed
), mf_txs_folio_counts AS (
  SELECT
    mf_txs_raw.hs_id,
    count(*) FILTER (WHERE mf_txs_raw.folio_matched) AS matched_cnt
  FROM mf_txs_raw
  GROUP BY mf_txs_raw.hs_id
), mf_txs_scoped AS (
  SELECT
    r.hs_id,
    r.benchmark_code,
    r.tx_id,
    r.cf_date,
    r.is_sell,
    r.tx_units,
    r.gross_cost
  FROM mf_txs_raw r
    JOIN mf_txs_folio_counts c ON c.hs_id = r.hs_id
  WHERE (c.matched_cnt > 0 AND r.folio_matched) OR c.matched_cnt = 0
), mf_sold_totals AS (
  SELECT
    hs_id,
    COALESCE(sum(tx_units) FILTER (WHERE is_sell), 0::double precision) AS total_sold_units
  FROM mf_txs_scoped
  GROUP BY hs_id
), mf_buy_cum AS (
  SELECT
    s.hs_id,
    s.benchmark_code,
    s.tx_id,
    s.cf_date,
    s.tx_units,
    s.gross_cost,
    sum(s.tx_units) OVER (PARTITION BY s.hs_id ORDER BY s.cf_date, s.tx_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS buy_cum_end,
    COALESCE(st.total_sold_units, 0::double precision) AS total_sold_units
  FROM mf_txs_scoped s
    LEFT JOIN mf_sold_totals st ON st.hs_id = s.hs_id
  WHERE NOT s.is_sell AND s.tx_units > 0::double precision
), mf_txs AS (
  SELECT
    bc.hs_id,
    bc.benchmark_code,
    bc.cf_date,
    -(bc.gross_cost * (GREATEST(0::double precision, bc.buy_cum_end - GREATEST(bc.total_sold_units, bc.buy_cum_end - bc.tx_units)) / NULLIF(bc.tx_units, 0::double precision))) AS cf_amount
  FROM mf_buy_cum bc
  WHERE GREATEST(0::double precision, bc.buy_cum_end - GREATEST(bc.total_sold_units, bc.buy_cum_end - bc.tx_units)) > 0.0001::double precision
), distinct_bench_lookup_dates AS (
  SELECT DISTINCT mf_txs.benchmark_code, mf_txs.cf_date AS target_date FROM mf_txs
  UNION
  SELECT DISTINCT mf_base.benchmark_code, mf_base.as_of_parsed AS target_date FROM mf_base
), bench_lookup AS (
  SELECT DISTINCT ON (d.benchmark_code, d.target_date)
    d.benchmark_code,
    d.target_date,
    b.nav
  FROM distinct_bench_lookup_dates d
    JOIN bench_nav b ON b.benchmark_code = d.benchmark_code AND b.parsed_date <= d.target_date
  ORDER BY d.benchmark_code, d.target_date, b.parsed_date DESC
), mf_tx_bench AS (
  SELECT
    mt.hs_id,
    mt.cf_amount,
    mt.cf_date,
    COALESCE(bl.nav, be.earliest_nav) AS bench_nav,
    CASE
      WHEN COALESCE(bl.nav, be.earliest_nav) > 0::double precision THEN (-mt.cf_amount) / COALESCE(bl.nav, be.earliest_nav)
      ELSE 0::double precision
    END AS bench_units
  FROM mf_txs mt
    LEFT JOIN bench_lookup bl ON bl.benchmark_code = mt.benchmark_code AND bl.target_date = mt.cf_date
    LEFT JOIN bench_earliest be ON be.benchmark_code = mt.benchmark_code
), mf_agg AS (
  SELECT
    mb.hs_id,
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
    COALESCE(max(bl_end.nav), max(be_end.earliest_nav)) AS end_bench_nav,
    COALESCE(
      (SELECT bl.nav FROM bench_lookup bl WHERE bl.benchmark_code = mb.benchmark_code AND bl.target_date = min(mtb.cf_date) LIMIT 1),
      max(be_end.earliest_nav)
    ) AS start_bench_nav
  FROM mf_base mb
    LEFT JOIN mf_tx_bench mtb ON mtb.hs_id = mb.hs_id
    LEFT JOIN bench_lookup bl_end ON bl_end.benchmark_code = mb.benchmark_code AND bl_end.target_date = mb.as_of_parsed
    LEFT JOIN bench_earliest be_end ON be_end.benchmark_code = mb.benchmark_code
  GROUP BY
    mb.hs_id, mb.report_id, mb.member_id, mb.scheme_id, mb.scheme_code,
    mb.folio_no, mb.as_of_date, mb.as_of_parsed, mb.purchase_value,
    mb.current_nav, mb.current_value, mb.gain, mb.absolute_return,
    mb.holding_days, mb.snapshot_cagr, mb.benchmark_code
), mf_calc AS (
  SELECT
    'mf'::text AS source,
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
      END::numeric, 2
    )::double precision AS annualised_cagr,
    CASE
      WHEN ma.tx_count = 1 AND ma.raw_amounts[1] < 0::double precision AND ma.current_value > 0::double precision THEN
        CASE
          WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) < 30 THEN round(((ma.current_value - abs(ma.raw_amounts[1])) / abs(ma.raw_amounts[1]) * 100.0::double precision)::numeric, 2)::double precision
          ELSE round(((power(ma.current_value / abs(ma.raw_amounts[1]), (365.0 / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)::numeric)::double precision) - 1.0::double precision) * 100.0::double precision)::numeric, 2)::double precision
        END
      WHEN ma.tx_count >= 2 THEN
        CASE
          WHEN ma.holding_days < 30 THEN round(ma.absolute_return::numeric, 2)::double precision
          ELSE portfolio.calc_xirr(ma.raw_amounts || ARRAY[ma.current_value], ma.raw_dates || ARRAY[ma.as_of_parsed])
        END
      ELSE round(ma.snapshot_cagr::numeric, 2)::double precision
    END AS portfolio_xirr,
    CASE
      WHEN ma.tx_count >= 1 AND ma.start_bench_nav > 0::double precision AND ma.end_bench_nav > 0::double precision THEN
        round(
          CASE
            WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) < 30 THEN (ma.end_bench_nav - ma.start_bench_nav) / ma.start_bench_nav * 100.0::double precision
            WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) <= 365 THEN (ma.end_bench_nav - ma.start_bench_nav) / ma.start_bench_nav * 100.0::double precision * 365.0::double precision / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)::double precision
            ELSE (power(ma.end_bench_nav / ma.start_bench_nav, (365.0 / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)::numeric)::double precision) - 1.0::double precision) * 100.0::double precision
          END::numeric, 2
        )::double precision
      ELSE NULL::double precision
    END AS benchmark_cagr,
    CASE
      WHEN ma.tx_count = 1 AND ma.start_bench_nav > 0::double precision AND ma.end_bench_nav > 0::double precision THEN
        CASE
          WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) < 30 THEN round(((ma.end_bench_nav - ma.start_bench_nav) / ma.start_bench_nav * 100.0::double precision)::numeric, 2)::double precision
          ELSE round(((power(ma.end_bench_nav / ma.start_bench_nav, (365.0 / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)::numeric)::double precision) - 1.0::double precision) * 100.0::double precision)::numeric, 2)::double precision
        END
      WHEN ma.tx_count >= 2 AND ma.total_bench_units > 0::double precision AND ma.end_bench_nav > 0::double precision THEN
        portfolio.calc_xirr(ma.raw_amounts || ARRAY[ma.total_bench_units * ma.end_bench_nav], ma.raw_dates || ARRAY[ma.as_of_parsed])
      ELSE NULL::double precision
    END AS benchmark_xirr,
    ma.current_nav
  FROM mf_agg ma
)
SELECT
  source,
  report_id,
  holding_key,
  member_id,
  scheme_id,
  scheme_code,
  folio_no,
  holding_type,
  benchmark_code,
  as_of_date,
  round(invested_value::numeric, 2)::double precision AS invested_value,
  round(current_value::numeric, 2)::double precision AS current_value,
  round(gain::numeric, 2)::double precision AS gain,
  round(absolute_return::numeric, 2)::double precision AS absolute_return,
  holding_days,
  annualised_cagr,
  portfolio_xirr,
  benchmark_cagr,
  benchmark_xirr,
  round((portfolio_xirr - COALESCE(benchmark_xirr, portfolio_xirr))::numeric, 2)::double precision AS alpha,
  current_nav
FROM mf_calc ar
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_mf_holdings_metrics_uq" ON "portfolio"."mv_mf_holdings_metrics" USING btree ("report_id", "holding_key");--> statement-breakpoint

CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_holdings_metrics" AS (
WITH wb_calc AS (
  SELECT
    'watchlist'::text AS source,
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
  SELECT
    'benchmark'::text AS source,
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
SELECT source, report_id, holding_key, member_id, scheme_id, scheme_code, folio_no, holding_type, benchmark_code, as_of_date, invested_value, current_value, gain, absolute_return, holding_days, annualised_cagr, portfolio_xirr, benchmark_cagr, benchmark_xirr, alpha, current_nav
FROM portfolio.mv_mf_holdings_metrics
UNION ALL
SELECT source, report_id, holding_key, member_id, scheme_id, scheme_code, folio_no, holding_type, benchmark_code, as_of_date, invested_value, current_value, gain, absolute_return, holding_days, annualised_cagr, portfolio_xirr, benchmark_cagr, benchmark_xirr, alpha, current_nav
FROM portfolio.mv_zerodha_holdings_metrics
UNION ALL
SELECT source, report_id, holding_key, member_id, scheme_id, scheme_code, folio_no, holding_type, benchmark_code, as_of_date, invested_value, current_value, gain, absolute_return, holding_days, annualised_cagr, portfolio_xirr, benchmark_cagr, benchmark_xirr, alpha, current_nav
FROM portfolio.mv_msfl_holdings_metrics
UNION ALL
SELECT
  wb.source, wb.report_id, wb.holding_key, wb.member_id, wb.scheme_id, wb.scheme_code, wb.folio_no, wb.holding_type, wb.benchmark_code, wb.as_of_date,
  round(wb.invested_value::numeric, 2)::double precision AS invested_value,
  round(wb.current_value::numeric, 2)::double precision AS current_value,
  round(wb.gain::numeric, 2)::double precision AS gain,
  round(wb.absolute_return::numeric, 2)::double precision AS absolute_return,
  wb.holding_days, wb.annualised_cagr, wb.portfolio_xirr, wb.benchmark_cagr, wb.benchmark_xirr,
  round((wb.portfolio_xirr - COALESCE(wb.benchmark_xirr, wb.portfolio_xirr))::numeric, 2)::double precision AS alpha,
  wb.current_nav
FROM wb_calc wb
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_holdings_metrics_uq" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source", "report_id", "holding_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_holdings_metrics_source_report_idx" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source", "report_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_holdings_metrics_scheme_idx" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source", "scheme_code", "report_id");--> statement-breakpoint

CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_portfolio_summary" AS (
WITH mf_active_holdings AS (
  SELECT
    hs.id AS hs_id,
    hs.report_id,
    r.as_of_date,
    CASE
      WHEN r.as_of_date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN r.as_of_date::date
      ELSE to_date(r.as_of_date, 'DD-MM-YYYY'::text)
    END AS as_of_parsed,
    COALESCE(hs.member_id, 0) AS member_id,
    hs.scheme_id,
    regexp_replace(upper(COALESCE(hs.folio_no, ''::text)), '[^A-Z0-9]', '', 'g') AS clean_folio,
    hs.purchase_value,
    hs.current_value,
    hs.gain,
    hs.holding_days
  FROM portfolio.holdings_snapshot hs
    JOIN portfolio.reports r ON r.id = hs.report_id
  WHERE hs.current_value > 0::double precision
), mf_hold_agg AS (
  SELECT
    report_id,
    as_of_date,
    as_of_parsed,
    member_id,
    count(*)::integer AS active_count,
    sum(purchase_value) AS invested_value,
    sum(current_value) AS current_value,
    sum(gain) AS gain,
    sum(holding_days::double precision * purchase_value) AS weighted_days_num
  FROM mf_active_holdings
  GROUP BY report_id, as_of_date, as_of_parsed, member_id
), mf_hold_all AS (
  SELECT
    report_id, as_of_date, as_of_parsed, 0 AS member_id,
    sum(active_count)::integer AS active_count,
    sum(invested_value) AS invested_value,
    sum(current_value) AS current_value,
    sum(gain) AS gain,
    sum(weighted_days_num) AS weighted_days_num
  FROM mf_hold_agg
  GROUP BY report_id, as_of_date, as_of_parsed
  UNION ALL
  SELECT report_id, as_of_date, as_of_parsed, member_id, active_count, invested_value, current_value, gain, weighted_days_num
  FROM mf_hold_agg
  WHERE member_id > 0
), mf_tx_raw AS (
  SELECT
    h.report_id,
    h.hs_id,
    h.member_id,
    t.id AS tx_id,
    CASE
      WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN t.date::date
      ELSE to_date(t.date, 'DD-MM-YYYY'::text)
    END AS cf_date,
    CASE
      WHEN upper(COALESCE(t.transaction_type, t.type, ''::text)) ~ '(SELL|REDEMPTION|SWITCH OUT|SWITCH_OUT|SWOUT|SWP|STP OUT|STP_OUT|STPOUT|TRANSFER OUT|TRANSFER_OUT|SYSTEMATIC TRANSFER OUT|SYSTEMATIC_TRANSFER_OUT|TRANS OUT|TOUT)'::text
        OR upper(COALESCE(t.type, ''::text)) = ANY (ARRAY['SELL'::text, 'REDEMPTION'::text])
      THEN true
      ELSE false
    END AS is_sell,
    abs(COALESCE(t.units, 0::double precision)) AS tx_units,
    CASE
      WHEN abs(COALESCE(t.amount, 0::double precision)) > 0::double precision THEN abs(t.amount)
      ELSE abs(COALESCE(t.units, 0::double precision) * COALESCE(t.nav, 0::double precision))
    END + abs(COALESCE(t.stamp_duty, 0::double precision)) AS gross_cost,
    (
      h.clean_folio = ''::text
      OR regexp_replace(upper(COALESCE(t.folio_no, ''::text)), '[^A-Z0-9]', '', 'g') = ''::text
      OR regexp_replace(upper(COALESCE(t.folio_no, ''::text)), '[^A-Z0-9]', '', 'g') = h.clean_folio
      OR POSITION(regexp_replace(upper(COALESCE(t.folio_no, ''::text)), '[^A-Z0-9]', '', 'g') IN h.clean_folio) > 0
      OR POSITION(h.clean_folio IN regexp_replace(upper(COALESCE(t.folio_no, ''::text)), '[^A-Z0-9]', '', 'g')) > 0
    ) AS folio_matched
  FROM mf_active_holdings h
    JOIN portfolio.transactions t ON t.member_id = h.member_id AND t.scheme_id = h.scheme_id
  WHERE
    CASE
      WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN t.date::date
      ELSE to_date(t.date, 'DD-MM-YYYY'::text)
    END <= h.as_of_parsed
), mf_tx_folio_counts AS (
  SELECT hs_id, count(*) FILTER (WHERE folio_matched) AS matched_cnt
  FROM mf_tx_raw
  GROUP BY hs_id
), mf_tx_scoped AS (
  SELECT r.report_id, r.hs_id, r.member_id, r.tx_id, r.cf_date, r.is_sell, r.tx_units, r.gross_cost
  FROM mf_tx_raw r
    JOIN mf_tx_folio_counts c ON c.hs_id = r.hs_id
  WHERE (c.matched_cnt > 0 AND r.folio_matched) OR c.matched_cnt = 0
), mf_sold_totals AS (
  SELECT hs_id, COALESCE(sum(tx_units) FILTER (WHERE is_sell), 0::double precision) AS total_sold_units
  FROM mf_tx_scoped
  GROUP BY hs_id
), mf_buy_cum AS (
  SELECT
    s.report_id,
    s.hs_id,
    s.member_id,
    s.tx_id,
    s.cf_date,
    s.tx_units,
    s.gross_cost,
    sum(s.tx_units) OVER (PARTITION BY s.hs_id ORDER BY s.cf_date, s.tx_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS buy_cum_end,
    COALESCE(st.total_sold_units, 0::double precision) AS total_sold_units
  FROM mf_tx_scoped s
    LEFT JOIN mf_sold_totals st ON st.hs_id = s.hs_id
  WHERE NOT s.is_sell AND s.tx_units > 0::double precision
), mf_tx_cf AS (
  SELECT
    bc.report_id,
    bc.member_id,
    bc.cf_date,
    -(bc.gross_cost * (GREATEST(0::double precision, bc.buy_cum_end - GREATEST(bc.total_sold_units, bc.buy_cum_end - bc.tx_units)) / NULLIF(bc.tx_units, 0::double precision))) AS cf_amount
  FROM mf_buy_cum bc
  WHERE GREATEST(0::double precision, bc.buy_cum_end - GREATEST(bc.total_sold_units, bc.buy_cum_end - bc.tx_units)) > 0.0001::double precision
), mf_bench_dates AS (
  SELECT DISTINCT cf_date AS target_date FROM mf_tx_cf
  UNION
  SELECT DISTINCT as_of_parsed AS target_date FROM mf_hold_all
), mf_bench_lookup AS (
  SELECT DISTINCT ON (d.target_date) d.target_date, b.nav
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
    END
  ) DESC
), mf_summary AS (
  SELECT
    'mf'::text AS source,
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
        CASE WHEN bl_cf.nav > 0::double precision THEN (-tc.cf_amount) / bl_cf.nav ELSE 0::double precision END
      ) > 0::double precision THEN portfolio.calc_xirr(
        array_agg(tc.cf_amount ORDER BY tc.cf_date) || ARRAY[sum(CASE WHEN bl_cf.nav > 0::double precision THEN (-tc.cf_amount) / bl_cf.nav ELSE 0::double precision END) * max(bl_end.nav)],
        array_agg(tc.cf_date ORDER BY tc.cf_date) || ARRAY[h.as_of_parsed]
      )
      ELSE 0::double precision
    END AS benchmark_xirr
  FROM mf_hold_all h
    LEFT JOIN mf_tx_cf tc ON tc.report_id = h.report_id AND (h.member_id = 0 OR tc.member_id = h.member_id)
    LEFT JOIN mf_bench_lookup bl_cf ON bl_cf.target_date = tc.cf_date
    LEFT JOIN mf_bench_lookup bl_end ON bl_end.target_date = h.as_of_parsed
  GROUP BY h.report_id, h.member_id, h.as_of_date, h.as_of_parsed, h.active_count, h.invested_value, h.current_value, h.gain, h.weighted_days_num
), z_ms_summary AS (
  SELECT
    hm.source,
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
      WHEN sum(CASE WHEN hm.benchmark_xirr IS NOT NULL THEN hm.current_value ELSE 0::double precision END) > 0::double precision
      THEN round((sum(COALESCE(hm.benchmark_xirr, 0::double precision) * hm.current_value) / sum(CASE WHEN hm.benchmark_xirr IS NOT NULL THEN hm.current_value ELSE 0::double precision END))::numeric, 2)::double precision
      ELSE 0::double precision
    END AS benchmark_xirr
  FROM portfolio.mv_all_holdings_metrics hm
  WHERE (hm.source = ANY (ARRAY['zerodha'::text, 'msfl'::text])) AND hm.current_value > 0::double precision
  GROUP BY hm.source, hm.report_id
)
SELECT
  source, report_id, member_id, as_of_date, active_count, invested_value, current_value, gain, abs_return_pct, weighted_holding_days, derived_cagr, portfolio_xirr, benchmark_xirr,
  round((portfolio_xirr - benchmark_xirr)::numeric, 2)::double precision AS alpha
FROM (
  SELECT source, report_id, member_id, as_of_date, active_count, invested_value, current_value, gain, abs_return_pct, weighted_holding_days, derived_cagr, portfolio_xirr, benchmark_xirr FROM mf_summary
  UNION ALL
  SELECT source, report_id, member_id, as_of_date, active_count, invested_value, current_value, gain, abs_return_pct, weighted_holding_days, derived_cagr, portfolio_xirr, benchmark_xirr FROM z_ms_summary
) s
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_portfolio_summary_uq" ON "portfolio"."mv_all_portfolio_summary" USING btree ("source", "report_id", "member_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_portfolio_summary_timeline_idx" ON "portfolio"."mv_all_portfolio_summary" USING btree ("source", "member_id", "report_id");--> statement-breakpoint

CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_portfolio_risk_metrics" AS (
WITH joined AS (
  SELECT hm.source, hm.report_id, hm.holding_type, hm.current_value, hm.annualised_cagr, ar.mean, ar.std_dev, ar.beta, ar.alpha, ar.sharpe, ar.sortino
  FROM portfolio.mv_all_holdings_metrics hm
    JOIN portfolio.mv_all_advanced_ratios ar ON ar.source = hm.source AND ar.scheme_code = hm.scheme_code
  WHERE (hm.source = ANY (ARRAY['mf'::text, 'zerodha'::text, 'msfl'::text])) AND hm.current_value > 0::double precision
), segmented AS (
  SELECT source, report_id, 'all'::text AS segment, current_value, annualised_cagr, mean, std_dev, beta, alpha, sharpe, sortino FROM joined
  UNION ALL
  SELECT source, report_id,
    CASE WHEN holding_type = ANY (ARRAY['stock'::text, 'equity'::text]) THEN 'stock'::text ELSE 'mutual_fund'::text END AS segment,
    current_value, annualised_cagr, mean, std_dev, beta, alpha, sharpe, sortino
  FROM joined
)
SELECT
  source, report_id, segment,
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

CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_switch_advisor" AS (
WITH scheme_agg AS (
  SELECT
    hm.source, hm.report_id, hm.scheme_id,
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
  SELECT
    sa.source, sa.report_id, sa.scheme_id, sa.scheme_code, sa.invested_value, sa.current_value, sa.holding_days, sa.portfolio_xirr, sa.benchmark_xirr, sa.alpha,
    CASE WHEN sa.source = 'mf'::text THEN COALESCE(s.name, ''::text) ELSE COALESCE(zs.name, ''::text) END AS scheme_name,
    CASE WHEN sa.source = 'mf'::text THEN COALESCE(s.category, 'Unclassified'::text) ELSE COALESCE(zs.category, 'Unclassified'::text) END AS category,
    tr.return_1y, tr.cagr_3y, tr.cagr_5y
  FROM scheme_agg sa
    LEFT JOIN portfolio.schemes s ON sa.source = 'mf'::text AND s.id = sa.scheme_id
    LEFT JOIN portfolio.zerodha_schemes zs ON sa.source = 'zerodha'::text AND zs.id = sa.scheme_id
    LEFT JOIN portfolio.mv_all_trailing_returns tr ON tr.source = sa.source AND tr.scheme_code = sa.scheme_code
), peer_pool AS (
  SELECT
    s.category, s.scheme_code_api AS peer_code, s.name AS peer_name,
    COALESCE(tr.cagr_3y, tr.return_1y) AS peer_score,
    row_number() OVER (PARTITION BY s.category ORDER BY COALESCE(tr.cagr_3y, tr.return_1y) DESC NULLS LAST) AS rn
  FROM portfolio.schemes s
    JOIN portfolio.mv_all_trailing_returns tr ON tr.source = 'mf'::text AND tr.scheme_code = s.scheme_code_api
  WHERE s.scheme_code_api IS NOT NULL AND COALESCE(tr.cagr_3y, tr.return_1y) IS NOT NULL
)
SELECT
  wm.source, wm.report_id, wm.scheme_id, wm.scheme_code, wm.scheme_name, wm.category,
  round(wm.invested_value::numeric, 2)::double precision AS invested_value,
  round(wm.current_value::numeric, 2)::double precision AS current_value,
  COALESCE(wm.holding_days, 0) AS holding_days,
  CASE
    WHEN COALESCE(wm.holding_days, 0) >= 1095 THEN 'chronic'::text
    WHEN COALESCE(wm.holding_days, 0) >= 365 THEN 'medium'::text
    ELSE 'recent'::text
  END AS tenure_bucket,
  wm.portfolio_xirr, wm.benchmark_xirr, wm.alpha, wm.return_1y, wm.cagr_3y, wm.cagr_5y,
  pp.peer_code AS top_peer_code, pp.peer_name AS top_peer_name, pp.peer_score AS top_peer_cagr
FROM with_meta wm
  LEFT JOIN peer_pool pp ON pp.category = wm.category AND pp.rn = 1
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_switch_advisor_uq" ON "portfolio"."mv_all_switch_advisor" USING btree ("source", "report_id", "scheme_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_switch_advisor_sort_idx" ON "portfolio"."mv_all_switch_advisor" USING btree ("source", "report_id", "current_value" DESC);--> statement-breakpoint

CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_nifty_trajectory" AS (
WITH pts AS (
  SELECT
    ps.source, ps.report_id, ps.as_of_date,
    CASE WHEN ps.as_of_date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN ps.as_of_date::date ELSE to_date(ps.as_of_date, 'DD-MM-YYYY'::text) END AS point_date,
    ps.invested_value,
    ps.current_value AS portfolio_value,
    ps.abs_return_pct AS portfolio_return_pct
  FROM portfolio.mv_all_portfolio_summary ps
  WHERE ps.member_id = 0 AND ps.invested_value > 0::double precision
), with_nifty AS (
  SELECT DISTINCT ON (p.source, p.point_date)
    p.source, p.report_id, p.point_date, p.invested_value, p.portfolio_value, p.portfolio_return_pct,
    b.nav AS nifty_nav
  FROM pts p
    LEFT JOIN portfolio.benchmark_nav_history b ON b.benchmark_code = '120716'::text AND b.nav > 0::double precision AND
      CASE WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date ELSE to_date(b.date, 'DD-MM-YYYY'::text) END <= p.point_date
  ORDER BY p.source, p.point_date, (
    CASE WHEN b.date ~ '^\d{4}-\d{2}-\d{2}$'::text THEN b.date::date ELSE to_date(b.date, 'DD-MM-YYYY'::text) END
  ) DESC
), with_base AS (
  SELECT
    wn.source, wn.report_id, wn.point_date, wn.invested_value, wn.portfolio_value, wn.portfolio_return_pct, wn.nifty_nav,
    first_value(wn.nifty_nav) OVER (PARTITION BY wn.source ORDER BY wn.point_date) AS base_nifty_nav
  FROM with_nifty wn
)
SELECT
  source, report_id, point_date::text AS point_date, invested_value, portfolio_value,
  COALESCE(nifty_nav, 0::double precision) AS nifty_nav,
  portfolio_return_pct,
  CASE WHEN base_nifty_nav > 0::double precision AND nifty_nav > 0::double precision THEN round(((nifty_nav - base_nifty_nav) / base_nifty_nav * 100.0::double precision)::numeric, 2)::double precision ELSE 0::double precision END AS nifty_return_pct,
  CASE WHEN base_nifty_nav > 0::double precision AND nifty_nav > 0::double precision THEN round((portfolio_return_pct - (nifty_nav - base_nifty_nav) / base_nifty_nav * 100.0::double precision)::numeric, 2)::double precision ELSE portfolio_return_pct END AS alpha_spread_pct
FROM with_base
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_nifty_trajectory_uq" ON "portfolio"."mv_all_nifty_trajectory" USING btree ("source", "point_date");--> statement-breakpoint

ANALYZE "portfolio"."mv_mf_holdings_metrics";--> statement-breakpoint
ANALYZE "portfolio"."mv_all_holdings_metrics";--> statement-breakpoint
ANALYZE "portfolio"."mv_all_portfolio_summary";--> statement-breakpoint
ANALYZE "portfolio"."mv_all_portfolio_risk_metrics";--> statement-breakpoint
ANALYZE "portfolio"."mv_all_switch_advisor";--> statement-breakpoint
ANALYZE "portfolio"."mv_all_nifty_trajectory";
