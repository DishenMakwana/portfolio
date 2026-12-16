DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_all_holdings_metrics" CASCADE;
--> statement-breakpoint
DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_mf_holdings_metrics" CASCADE;
--> statement-breakpoint
DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_zerodha_holdings_metrics" CASCADE;
--> statement-breakpoint
DROP MATERIALIZED VIEW IF EXISTS "portfolio"."mv_msfl_holdings_metrics" CASCADE;
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_mf_holdings_metrics" AS (
WITH bench_nav AS (
  SELECT
    benchmark_code,
    nav,
    CASE
      WHEN date ~ '^\d{4}-\d{2}-\d{2}$' THEN date::date
      ELSE to_date(date, 'DD-MM-YYYY')
    END AS parsed_date
  FROM portfolio.benchmark_nav_history
  WHERE nav > 0
),
bench_earliest AS (
  SELECT DISTINCT ON (benchmark_code)
    benchmark_code,
    nav AS earliest_nav
  FROM bench_nav
  ORDER BY benchmark_code, parsed_date ASC
),

-- 1) Global Mutual Funds (holdings_snapshot + transactions + benchmark_rules)
mf_base AS (
  SELECT
    hs.id AS hs_id,
    hs.report_id,
    hs.member_id,
    hs.scheme_id,
    COALESCE(s.scheme_code_api, '') AS scheme_code,
    hs.folio_no,
    r.as_of_date,
    CASE
      WHEN hs.report_id = (SELECT MAX(id) FROM portfolio.reports)
       AND ln.latest_parsed_date IS NOT NULL
       AND ln.latest_nav > 0
      THEN ln.latest_parsed_date
      WHEN r.as_of_date ~ '^\d{4}-\d{2}-\d{2}$' THEN r.as_of_date::date
      ELSE to_date(r.as_of_date, 'DD-MM-YYYY')
    END AS as_of_parsed,
    hs.purchase_value,
    CASE
      WHEN hs.report_id = (SELECT MAX(id) FROM portfolio.reports) AND ln.latest_nav > 0
      THEN ln.latest_nav
      ELSE hs.current_nav
    END AS current_nav,
    CASE
      WHEN hs.report_id = (SELECT MAX(id) FROM portfolio.reports) AND ln.latest_nav > 0
      THEN ROUND((hs.balance_units * ln.latest_nav)::numeric, 2)::double precision
      ELSE hs.current_value
    END AS current_value,
    CASE
      WHEN hs.report_id = (SELECT MAX(id) FROM portfolio.reports) AND ln.latest_nav > 0
      THEN ROUND(((hs.balance_units * ln.latest_nav) - hs.purchase_value)::numeric, 2)::double precision
      ELSE hs.gain
    END AS gain,
    CASE
      WHEN hs.report_id = (SELECT MAX(id) FROM portfolio.reports) AND ln.latest_nav > 0 AND hs.purchase_value > 0
      THEN (((hs.balance_units * ln.latest_nav) - hs.purchase_value) / hs.purchase_value) * 100.0
      ELSE hs.absolute_return
    END AS absolute_return,
    hs.holding_days,
    hs.cagr AS snapshot_cagr,
    COALESCE(
      (SELECT br.benchmark_code
       FROM portfolio.benchmark_rules br
       WHERE (br.scheme_name_pattern IS NOT NULL AND br.scheme_name_pattern <> '' AND s.name ~* br.scheme_name_pattern)
          OR (br.category_pattern IS NOT NULL AND br.category_pattern <> '' AND s.category ~* br.category_pattern)
       ORDER BY br.priority DESC, br.id ASC
       LIMIT 1),
      '120716'
    ) AS benchmark_code
  FROM portfolio.holdings_snapshot hs
  JOIN portfolio.reports r ON r.id = hs.report_id
  JOIN portfolio.schemes s ON s.id = hs.scheme_id
  LEFT JOIN portfolio.mv_all_latest_nav ln
    ON ln.source = 'mf' AND ln.scheme_code = COALESCE(s.scheme_code_api, '')
  WHERE hs.current_value > 0
),
mf_txs_raw AS (
  SELECT
    mb.hs_id,
    mb.benchmark_code,
    CASE
      WHEN UPPER(COALESCE(t.type, '')) IN ('BUY', 'PURCHASE', 'SIP', 'SWITCH IN', 'SWITCH_IN', 'ADD', 'ADDITIONAL PURCHASE', 'DIVIDEND REINVEST')
        OR UPPER(COALESCE(t.transaction_type, '')) ~ '(PURCHASE|SIP|SWITCH IN|BUY|REINVEST|ALLOT)'
      THEN -ABS(t.amount)
      ELSE ABS(t.amount)
    END AS cf_amount,
    CASE
      WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$' THEN t.date::date
      ELSE to_date(t.date, 'DD-MM-YYYY')
    END AS cf_date,
    (
      mb.folio_no IS NULL OR mb.folio_no = ''
      OR t.folio_no IS NULL OR t.folio_no = ''
      OR t.folio_no = mb.folio_no
      OR POSITION(t.folio_no IN mb.folio_no) > 0
    ) AS folio_matched
  FROM mf_base mb
  JOIN portfolio.transactions t
    ON t.member_id = mb.member_id
   AND t.scheme_id = mb.scheme_id
  WHERE (
    CASE
      WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$' THEN t.date::date
      ELSE to_date(t.date, 'DD-MM-YYYY')
    END
  ) <= mb.as_of_parsed
),
mf_txs_folio_counts AS (
  SELECT hs_id, COUNT(*) FILTER (WHERE folio_matched) AS matched_cnt
  FROM mf_txs_raw
  GROUP BY hs_id
),
mf_txs AS (
  SELECT
    r.hs_id,
    r.benchmark_code,
    r.cf_amount,
    r.cf_date
  FROM mf_txs_raw r
  JOIN mf_txs_folio_counts c ON c.hs_id = r.hs_id
  WHERE (c.matched_cnt > 0 AND r.folio_matched) OR c.matched_cnt = 0
),
distinct_bench_lookup_dates AS (
  SELECT DISTINCT benchmark_code, cf_date AS target_date FROM mf_txs
  UNION
  SELECT DISTINCT benchmark_code, as_of_parsed AS target_date FROM mf_base
),
bench_lookup AS (
  SELECT DISTINCT ON (d.benchmark_code, d.target_date)
    d.benchmark_code,
    d.target_date,
    b.nav
  FROM distinct_bench_lookup_dates d
  JOIN bench_nav b
    ON b.benchmark_code = d.benchmark_code
   AND b.parsed_date <= d.target_date
  ORDER BY d.benchmark_code, d.target_date, b.parsed_date DESC
),
mf_tx_bench AS (
  SELECT
    mt.hs_id,
    mt.cf_amount,
    mt.cf_date,
    COALESCE(bl.nav, be.earliest_nav) AS bench_nav,
    CASE WHEN COALESCE(bl.nav, be.earliest_nav) > 0 THEN (-mt.cf_amount) / COALESCE(bl.nav, be.earliest_nav) ELSE 0 END AS bench_units
  FROM mf_txs mt
  LEFT JOIN bench_lookup bl
    ON bl.benchmark_code = mt.benchmark_code AND bl.target_date = mt.cf_date
  LEFT JOIN bench_earliest be
    ON be.benchmark_code = mt.benchmark_code
),
mf_agg AS (
  SELECT
    mb.*,
    COUNT(mtb.cf_date)::integer AS tx_count,
    MIN(mtb.cf_date) AS first_tx_date,
    ARRAY_AGG(mtb.cf_amount ORDER BY mtb.cf_date ASC) AS raw_amounts,
    ARRAY_AGG(mtb.cf_date ORDER BY mtb.cf_date ASC) AS raw_dates,
    SUM(mtb.bench_units) AS total_bench_units,
    COALESCE(MAX(bl_end.nav), MAX(be_end.earliest_nav)) AS end_bench_nav,
    COALESCE((SELECT bl.nav FROM bench_lookup bl WHERE bl.benchmark_code = mb.benchmark_code AND bl.target_date = MIN(mtb.cf_date) LIMIT 1), MAX(be_end.earliest_nav)) AS start_bench_nav
  FROM mf_base mb
  LEFT JOIN mf_tx_bench mtb ON mtb.hs_id = mb.hs_id
  LEFT JOIN bench_lookup bl_end ON bl_end.benchmark_code = mb.benchmark_code AND bl_end.target_date = mb.as_of_parsed
  LEFT JOIN bench_earliest be_end ON be_end.benchmark_code = mb.benchmark_code
  GROUP BY
    mb.hs_id, mb.report_id, mb.member_id, mb.scheme_id, mb.scheme_code,
    mb.folio_no, mb.as_of_date, mb.as_of_parsed, mb.purchase_value,
    mb.current_nav, mb.current_value, mb.gain, mb.absolute_return,
    mb.holding_days, mb.snapshot_cagr, mb.benchmark_code
),
mf_calc AS (
  SELECT
    'mf'::text AS source,
    ma.report_id,
    ('hs:' || ma.hs_id::text) AS holding_key,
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
    ROUND(
      (CASE
        WHEN ma.holding_days < 30 THEN ma.absolute_return
        WHEN ma.holding_days <= 365 AND ma.holding_days > 0 THEN (ma.absolute_return * 365.0) / ma.holding_days
        ELSE ma.snapshot_cagr
      END)::numeric, 2
    )::double precision AS annualised_cagr,
    CASE
      WHEN ma.tx_count = 1 AND ma.raw_amounts[1] < 0 AND ma.current_value > 0 THEN
        CASE
          WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) < 30
            THEN ROUND((((ma.current_value - ABS(ma.raw_amounts[1])) / ABS(ma.raw_amounts[1])) * 100.0)::numeric, 2)::double precision
          ELSE ROUND(((POWER(ma.current_value / ABS(ma.raw_amounts[1]), 365.0 / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)) - 1.0) * 100.0)::numeric, 2)::double precision
        END
      WHEN ma.tx_count >= 2 THEN
        CASE
          WHEN ma.holding_days < 30 THEN ROUND(ma.absolute_return::numeric, 2)::double precision
          ELSE portfolio.calc_xirr(ma.raw_amounts || ARRAY[ma.current_value], ma.raw_dates || ARRAY[ma.as_of_parsed])
        END
      ELSE ROUND(ma.snapshot_cagr::numeric, 2)::double precision
    END AS portfolio_xirr,
    CASE
      WHEN ma.tx_count >= 1 AND ma.start_bench_nav > 0 AND ma.end_bench_nav > 0 THEN
        ROUND(
          (CASE
            WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) < 30
              THEN ((ma.end_bench_nav - ma.start_bench_nav) / ma.start_bench_nav) * 100.0
            WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) <= 365
              THEN (((ma.end_bench_nav - ma.start_bench_nav) / ma.start_bench_nav) * 100.0 * 365.0) / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)
            ELSE (POWER(ma.end_bench_nav / ma.start_bench_nav, 365.0 / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)) - 1.0) * 100.0
          END)::numeric, 2
        )::double precision
      ELSE NULL
    END AS benchmark_cagr,
    CASE
      WHEN ma.tx_count = 1 AND ma.start_bench_nav > 0 AND ma.end_bench_nav > 0 THEN
        CASE
          WHEN GREATEST(1, ma.as_of_parsed - ma.first_tx_date) < 30
            THEN ROUND((((ma.end_bench_nav - ma.start_bench_nav) / ma.start_bench_nav) * 100.0)::numeric, 2)::double precision
          ELSE ROUND(((POWER(ma.end_bench_nav / ma.start_bench_nav, 365.0 / GREATEST(1, ma.as_of_parsed - ma.first_tx_date)) - 1.0) * 100.0)::numeric, 2)::double precision
        END
      WHEN ma.tx_count >= 2 AND ma.total_bench_units > 0 AND ma.end_bench_nav > 0 THEN
        portfolio.calc_xirr(
          ma.raw_amounts || ARRAY[ma.total_bench_units * ma.end_bench_nav],
          ma.raw_dates || ARRAY[ma.as_of_parsed]
        )
      ELSE NULL
    END AS benchmark_xirr,
    ma.current_nav
  FROM mf_agg ma
),
calc_rows AS (SELECT * FROM mf_calc)
SELECT
  ar.source,
  ar.report_id,
  ar.holding_key,
  ar.member_id,
  ar.scheme_id,
  ar.scheme_code,
  ar.folio_no,
  ar.holding_type,
  ar.benchmark_code,
  ar.as_of_date,
  ROUND(ar.invested_value::numeric, 2)::double precision AS invested_value,
  ROUND(ar.current_value::numeric, 2)::double precision AS current_value,
  ROUND(ar.gain::numeric, 2)::double precision AS gain,
  ROUND(ar.absolute_return::numeric, 2)::double precision AS absolute_return,
  ar.holding_days,
  ar.annualised_cagr,
  ar.portfolio_xirr,
  ar.benchmark_cagr,
  ar.benchmark_xirr,
  ROUND((ar.portfolio_xirr - COALESCE(ar.benchmark_xirr, ar.portfolio_xirr))::numeric, 2)::double precision AS alpha,
  ar.current_nav
FROM calc_rows ar

);
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_zerodha_holdings_metrics" AS (
WITH bench_nav AS (
  SELECT
    benchmark_code,
    nav,
    CASE
      WHEN date ~ '^\d{4}-\d{2}-\d{2}$' THEN date::date
      ELSE to_date(date, 'DD-MM-YYYY')
    END AS parsed_date
  FROM portfolio.benchmark_nav_history
  WHERE nav > 0
),
bench_earliest AS (
  SELECT DISTINCT ON (benchmark_code)
    benchmark_code,
    nav AS earliest_nav
  FROM bench_nav
  ORDER BY benchmark_code, parsed_date ASC
),

z_latest_reports AS (
  SELECT MAX(id) AS report_id
  FROM portfolio.zerodha_reports
  GROUP BY COALESCE(member_id, 0)
),
z_base AS (
  SELECT
    zh.id AS zh_id,
    zh.report_id,
    zr.member_id,
    zh.scheme_id,
    COALESCE(zs.scheme_code_api, '') AS scheme_code,
    COALESCE(zs.holding_type, 'stock') AS holding_type,
    zr.as_of_date,
    CASE
      WHEN zh.report_id IN (SELECT report_id FROM z_latest_reports)
       AND ln.latest_parsed_date IS NOT NULL
       AND ln.latest_nav > 0
      THEN ln.latest_parsed_date
      WHEN zr.as_of_date ~ '^\d{4}-\d{2}-\d{2}$' THEN zr.as_of_date::date
      ELSE to_date(zr.as_of_date, 'DD-MM-YYYY')
    END AS as_of_parsed,
    zh.average_price,
    CASE
      WHEN zh.report_id IN (SELECT report_id FROM z_latest_reports) AND ln.latest_nav > 0
      THEN ln.latest_nav
      ELSE zh.current_price
    END AS current_price,
    zh.invested_value,
    CASE
      WHEN zh.report_id IN (SELECT report_id FROM z_latest_reports) AND ln.latest_nav > 0
      THEN ROUND((zh.quantity * ln.latest_nav)::numeric, 2)::double precision
      ELSE zh.current_value
    END AS current_value,
    CASE
      WHEN zh.report_id IN (SELECT report_id FROM z_latest_reports) AND ln.latest_nav > 0
      THEN ROUND(((zh.quantity * ln.latest_nav) - zh.invested_value)::numeric, 2)::double precision
      ELSE zh.unrealized_pnl
    END AS gain,
    CASE
      WHEN zh.report_id IN (SELECT report_id FROM z_latest_reports) AND ln.latest_nav > 0 AND zh.invested_value > 0
      THEN (((zh.quantity * ln.latest_nav) - zh.invested_value) / zh.invested_value) * 100.0
      ELSE zh.unrealized_pnl_pct
    END AS absolute_return,
    CASE
      WHEN COALESCE(zs.holding_type, 'stock') = 'mutual_fund' THEN
        COALESCE(
          (SELECT br.benchmark_code
           FROM portfolio.benchmark_rules br
           WHERE (br.scheme_name_pattern IS NOT NULL AND br.scheme_name_pattern <> '' AND zs.name ~* br.scheme_name_pattern)
              OR (br.category_pattern IS NOT NULL AND br.category_pattern <> '' AND zs.category ~* br.category_pattern)
           ORDER BY br.priority DESC, br.id ASC
           LIMIT 1),
          '120716'
        )
      ELSE '120716'
    END AS benchmark_code
  FROM portfolio.zerodha_holdings zh
  JOIN portfolio.zerodha_reports zr ON zr.id = zh.report_id
  JOIN portfolio.zerodha_schemes zs ON zs.id = zh.scheme_id
  LEFT JOIN portfolio.mv_all_latest_nav ln
    ON ln.source = 'zerodha' AND ln.scheme_code = COALESCE(zs.scheme_code_api, '')
  WHERE zh.current_value > 0
),
z_distinct_keys AS (
  SELECT DISTINCT scheme_code, average_price, as_of_parsed
  FROM z_base
  WHERE scheme_code <> ''
),
z_entry_lookup AS (
  SELECT DISTINCT ON (zk.scheme_code, zk.average_price, zk.as_of_parsed)
    zk.scheme_code,
    zk.average_price,
    zk.as_of_parsed,
    CASE WHEN znh.date ~ '^\d{4}-\d{2}-\d{2}$' THEN znh.date::date ELSE to_date(znh.date, 'DD-MM-YYYY') END AS entry_date
  FROM z_distinct_keys zk
  JOIN portfolio.zerodha_scheme_nav_history znh
    ON znh.scheme_code = zk.scheme_code
   AND znh.nav > 0
   AND (CASE WHEN znh.date ~ '^\d{4}-\d{2}-\d{2}$' THEN znh.date::date ELSE to_date(znh.date, 'DD-MM-YYYY') END) <= zk.as_of_parsed
  ORDER BY zk.scheme_code, zk.average_price, zk.as_of_parsed,
    ABS(znh.nav - zk.average_price) ASC,
    (CASE WHEN znh.date ~ '^\d{4}-\d{2}-\d{2}$' THEN znh.date::date ELSE to_date(znh.date, 'DD-MM-YYYY') END) DESC
),
z_synth AS (
  SELECT
    zb.*,
    COALESCE(zel.entry_date, zb.as_of_parsed) AS entry_date
  FROM z_base zb
  LEFT JOIN z_entry_lookup zel
    ON zel.scheme_code = zb.scheme_code
   AND zel.average_price = zb.average_price
   AND zel.as_of_parsed = zb.as_of_parsed
),
z_txs AS (
  SELECT
    zb.zh_id,
    zb.benchmark_code,
    CASE
      WHEN UPPER(COALESCE(zt.type, '')) IN ('BUY', 'PURCHASE', 'SIP', 'ALLOT')
      THEN -ABS(zt.amount)
      ELSE ABS(zt.amount)
    END AS cf_amount,
    CASE
      WHEN zt.date ~ '^\d{4}-\d{2}-\d{2}$' THEN zt.date::date
      ELSE to_date(zt.date, 'DD-MM-YYYY')
    END AS cf_date
  FROM z_base zb
  JOIN portfolio.zerodha_transactions zt
    ON zt.scheme_id = zb.scheme_id
   AND (zb.member_id IS NULL OR zt.member_id = zb.member_id)
  WHERE (
    CASE
      WHEN zt.date ~ '^\d{4}-\d{2}-\d{2}$' THEN zt.date::date
      ELSE to_date(zt.date, 'DD-MM-YYYY')
    END
  ) <= zb.as_of_parsed
),
z_bench_dates AS (
  SELECT DISTINCT benchmark_code, cf_date AS target_date FROM z_txs
  UNION
  SELECT DISTINCT benchmark_code, as_of_parsed AS target_date FROM z_synth
  UNION
  SELECT DISTINCT benchmark_code, entry_date AS target_date FROM z_synth
),
z_bench_lookup AS (
  SELECT DISTINCT ON (d.benchmark_code, d.target_date)
    d.benchmark_code,
    d.target_date,
    b.nav
  FROM z_bench_dates d
  JOIN bench_nav b
    ON b.benchmark_code = d.benchmark_code
   AND b.parsed_date <= d.target_date
  ORDER BY d.benchmark_code, d.target_date, b.parsed_date DESC
),
z_tx_bench AS (
  SELECT
    zt.zh_id,
    zt.cf_amount,
    zt.cf_date,
    COALESCE(bl.nav, be.earliest_nav) AS bench_nav,
    CASE WHEN COALESCE(bl.nav, be.earliest_nav) > 0 THEN (-zt.cf_amount) / COALESCE(bl.nav, be.earliest_nav) ELSE 0 END AS bench_units
  FROM z_txs zt
  LEFT JOIN z_bench_lookup bl ON bl.benchmark_code = zt.benchmark_code AND bl.target_date = zt.cf_date
  LEFT JOIN bench_earliest be ON be.benchmark_code = zt.benchmark_code
),
z_agg AS (
  SELECT
    zs.*,
    COUNT(ztb.cf_date)::integer AS tx_count,
    MIN(ztb.cf_date) AS first_tx_date,
    ARRAY_AGG(ztb.cf_amount ORDER BY ztb.cf_date ASC) AS raw_amounts,
    ARRAY_AGG(ztb.cf_date ORDER BY ztb.cf_date ASC) AS raw_dates,
    SUM(ztb.bench_units) AS total_bench_units,
    COALESCE(MAX(bl_end.nav), MAX(be_end.earliest_nav)) AS end_bench_nav,
    COALESCE(
      (SELECT bl.nav FROM z_bench_lookup bl WHERE bl.benchmark_code = zs.benchmark_code AND bl.target_date = COALESCE(MIN(ztb.cf_date), zs.entry_date) LIMIT 1),
      MAX(be_end.earliest_nav)
    ) AS start_bench_nav
  FROM z_synth zs
  LEFT JOIN z_tx_bench ztb ON ztb.zh_id = zs.zh_id
  LEFT JOIN z_bench_lookup bl_end ON bl_end.benchmark_code = zs.benchmark_code AND bl_end.target_date = zs.as_of_parsed
  LEFT JOIN bench_earliest be_end ON be_end.benchmark_code = zs.benchmark_code
  GROUP BY
    zs.zh_id, zs.report_id, zs.member_id, zs.scheme_id, zs.scheme_code,
    zs.holding_type, zs.as_of_date, zs.as_of_parsed, zs.average_price,
    zs.current_price, zs.invested_value, zs.current_value, zs.gain,
    zs.absolute_return, zs.benchmark_code, zs.entry_date
),
calc_rows AS (
  SELECT
    'zerodha'::text AS source,
    za.report_id,
    ('zh:' || za.zh_id::text) AS holding_key,
    za.member_id,
    za.scheme_id,
    za.scheme_code,
    NULL::text AS folio_no,
    za.holding_type,
    za.benchmark_code,
    za.as_of_date,
    za.invested_value,
    za.current_value,
    za.gain,
    za.absolute_return,
    GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date))::integer AS holding_days,
    CASE
      WHEN GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date)) < 30 THEN ROUND(za.absolute_return::numeric, 2)::double precision
      WHEN za.tx_count >= 1 THEN
        portfolio.calc_xirr(za.raw_amounts || ARRAY[za.current_value], za.raw_dates || ARRAY[za.as_of_parsed])
      WHEN za.invested_value > 0 AND za.current_value > 0 AND GREATEST(1, za.as_of_parsed - za.entry_date) >= 30 THEN
        ROUND(((POWER(za.current_value / za.invested_value, 365.0 / GREATEST(1, za.as_of_parsed - za.entry_date)) - 1.0) * 100.0)::numeric, 2)::double precision
      ELSE ROUND(za.absolute_return::numeric, 2)::double precision
    END AS annualised_cagr,
    CASE
      WHEN GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date)) < 30 THEN ROUND(za.absolute_return::numeric, 2)::double precision
      WHEN za.tx_count >= 1 THEN
        portfolio.calc_xirr(za.raw_amounts || ARRAY[za.current_value], za.raw_dates || ARRAY[za.as_of_parsed])
      WHEN za.invested_value > 0 AND za.current_value > 0 AND GREATEST(1, za.as_of_parsed - za.entry_date) >= 30 THEN
        ROUND(((POWER(za.current_value / za.invested_value, 365.0 / GREATEST(1, za.as_of_parsed - za.entry_date)) - 1.0) * 100.0)::numeric, 2)::double precision
      ELSE ROUND(za.absolute_return::numeric, 2)::double precision
    END AS portfolio_xirr,
    CASE
      WHEN za.start_bench_nav > 0 AND za.end_bench_nav > 0 THEN
        ROUND(
          (CASE
            WHEN GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date)) < 30
              THEN ((za.end_bench_nav - za.start_bench_nav) / za.start_bench_nav) * 100.0
            WHEN GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date)) <= 365
              THEN (((za.end_bench_nav - za.start_bench_nav) / za.start_bench_nav) * 100.0 * 365.0) / GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date))
            ELSE (POWER(za.end_bench_nav / za.start_bench_nav, 365.0 / GREATEST(1, za.as_of_parsed - COALESCE(za.first_tx_date, za.entry_date))) - 1.0) * 100.0
          END)::numeric, 2
        )::double precision
      ELSE NULL
    END AS benchmark_cagr,
    CASE
      WHEN za.tx_count = 1 AND za.start_bench_nav > 0 AND za.end_bench_nav > 0 THEN
        CASE
          WHEN GREATEST(1, za.as_of_parsed - za.first_tx_date) < 30
            THEN ROUND((((za.end_bench_nav - za.start_bench_nav) / za.start_bench_nav) * 100.0)::numeric, 2)::double precision
          ELSE ROUND(((POWER(za.end_bench_nav / za.start_bench_nav, 365.0 / GREATEST(1, za.as_of_parsed - za.first_tx_date)) - 1.0) * 100.0)::numeric, 2)::double precision
        END
      WHEN za.tx_count >= 2 AND za.total_bench_units > 0 AND za.end_bench_nav > 0 THEN
        CASE
          WHEN GREATEST(1, za.as_of_parsed - za.first_tx_date) < 30
            THEN ROUND((((za.total_bench_units * za.end_bench_nav - za.invested_value) / NULLIF(za.invested_value, 0)) * 100.0)::numeric, 2)::double precision
          ELSE portfolio.calc_xirr(
            za.raw_amounts || ARRAY[za.total_bench_units * za.end_bench_nav],
            za.raw_dates || ARRAY[za.as_of_parsed]
          )
        END
      WHEN za.start_bench_nav > 0 AND za.end_bench_nav > 0 THEN
        ROUND(
          (CASE
            WHEN GREATEST(1, za.as_of_parsed - za.entry_date) < 30
              THEN ((za.end_bench_nav - za.start_bench_nav) / za.start_bench_nav) * 100.0
            ELSE (POWER(za.end_bench_nav / za.start_bench_nav, 365.0 / GREATEST(1, za.as_of_parsed - za.entry_date)) - 1.0) * 100.0
          END)::numeric, 2
        )::double precision
      ELSE NULL
    END AS benchmark_xirr,
    za.current_price AS current_nav
  FROM z_agg za
)
SELECT
  ar.source,
  ar.report_id,
  ar.holding_key,
  ar.member_id,
  ar.scheme_id,
  ar.scheme_code,
  ar.folio_no,
  ar.holding_type,
  ar.benchmark_code,
  ar.as_of_date,
  ROUND(ar.invested_value::numeric, 2)::double precision AS invested_value,
  ROUND(ar.current_value::numeric, 2)::double precision AS current_value,
  ROUND(ar.gain::numeric, 2)::double precision AS gain,
  ROUND(ar.absolute_return::numeric, 2)::double precision AS absolute_return,
  ar.holding_days,
  ar.annualised_cagr,
  ar.portfolio_xirr,
  ar.benchmark_cagr,
  ar.benchmark_xirr,
  ROUND((ar.portfolio_xirr - COALESCE(ar.benchmark_xirr, ar.portfolio_xirr))::numeric, 2)::double precision AS alpha,
  ar.current_nav
FROM calc_rows ar

);
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_msfl_holdings_metrics" AS (
WITH bench_nav AS (
  SELECT
    benchmark_code,
    nav,
    CASE
      WHEN date ~ '^\d{4}-\d{2}-\d{2}$' THEN date::date
      ELSE to_date(date, 'DD-MM-YYYY')
    END AS parsed_date
  FROM portfolio.benchmark_nav_history
  WHERE nav > 0
),
bench_earliest AS (
  SELECT DISTINCT ON (benchmark_code)
    benchmark_code,
    nav AS earliest_nav
  FROM bench_nav
  ORDER BY benchmark_code, parsed_date ASC
),

m_base AS (
  SELECT
    mh.id AS mh_id,
    mh.report_id,
    mh.scheme_id,
    COALESCE(ms.scheme_code_api, '') AS scheme_code,
    COALESCE(ms.holding_type, 'stock') AS holding_type,
    mr.as_of_date,
    CASE
      WHEN mh.report_id = (SELECT MAX(id) FROM portfolio.msfl_reports)
       AND ln.latest_parsed_date IS NOT NULL
       AND ln.latest_nav > 0
      THEN ln.latest_parsed_date
      WHEN mr.as_of_date ~ '^\d{4}-\d{2}-\d{2}$' THEN mr.as_of_date::date
      ELSE to_date(mr.as_of_date, 'DD-MM-YYYY')
    END AS as_of_parsed,
    mh.average_price,
    CASE
      WHEN mh.report_id = (SELECT MAX(id) FROM portfolio.msfl_reports) AND ln.latest_nav > 0
      THEN ln.latest_nav
      ELSE mh.current_price
    END AS current_price,
    mh.invested_value,
    CASE
      WHEN mh.report_id = (SELECT MAX(id) FROM portfolio.msfl_reports) AND ln.latest_nav > 0
      THEN ROUND((mh.quantity * ln.latest_nav)::numeric, 2)::double precision
      ELSE mh.current_value
    END AS current_value,
    CASE
      WHEN mh.report_id = (SELECT MAX(id) FROM portfolio.msfl_reports) AND ln.latest_nav > 0
      THEN ROUND(((mh.quantity * ln.latest_nav) - mh.invested_value)::numeric, 2)::double precision
      ELSE mh.unrealized_pnl
    END AS gain,
    CASE
      WHEN mh.report_id = (SELECT MAX(id) FROM portfolio.msfl_reports) AND ln.latest_nav > 0 AND mh.invested_value > 0
      THEN (((mh.quantity * ln.latest_nav) - mh.invested_value) / mh.invested_value) * 100.0
      ELSE mh.unrealized_pnl_pct
    END AS absolute_return
  FROM portfolio.msfl_holdings mh
  JOIN portfolio.msfl_reports mr ON mr.id = mh.report_id
  JOIN portfolio.msfl_schemes ms ON ms.id = mh.scheme_id
  LEFT JOIN portfolio.mv_all_latest_nav ln
    ON ln.source = 'msfl' AND ln.scheme_code = COALESCE(ms.scheme_code_api, '')
  WHERE mh.current_value > 0
),
m_distinct_keys AS (
  SELECT DISTINCT scheme_code, average_price, as_of_parsed
  FROM m_base
  WHERE scheme_code <> ''
),
m_entry_lookup AS (
  SELECT DISTINCT ON (mk.scheme_code, mk.average_price, mk.as_of_parsed)
    mk.scheme_code,
    mk.average_price,
    mk.as_of_parsed,
    CASE WHEN mnh.date ~ '^\d{4}-\d{2}-\d{2}$' THEN mnh.date::date ELSE to_date(mnh.date, 'DD-MM-YYYY') END AS entry_date
  FROM m_distinct_keys mk
  JOIN portfolio.msfl_scheme_nav_history mnh
    ON mnh.scheme_code = mk.scheme_code
   AND mnh.nav > 0
   AND (CASE WHEN mnh.date ~ '^\d{4}-\d{2}-\d{2}$' THEN mnh.date::date ELSE to_date(mnh.date, 'DD-MM-YYYY') END) <= mk.as_of_parsed
  ORDER BY mk.scheme_code, mk.average_price, mk.as_of_parsed,
    ABS(mnh.nav - mk.average_price) ASC,
    (CASE WHEN mnh.date ~ '^\d{4}-\d{2}-\d{2}$' THEN mnh.date::date ELSE to_date(mnh.date, 'DD-MM-YYYY') END) DESC
),
m_synth AS (
  SELECT
    mb.*,
    COALESCE(mel.entry_date, mb.as_of_parsed) AS entry_date,
    (SELECT b.nav FROM bench_nav b WHERE b.benchmark_code = '120716' AND b.parsed_date <= mb.as_of_parsed ORDER BY b.parsed_date DESC LIMIT 1) AS end_bench_nav
  FROM m_base mb
  LEFT JOIN m_entry_lookup mel
    ON mel.scheme_code = mb.scheme_code
   AND mel.average_price = mb.average_price
   AND mel.as_of_parsed = mb.as_of_parsed
),
m_with_bench AS (
  SELECT
    ms.*,
    COALESCE(
      (SELECT b.nav FROM bench_nav b WHERE b.benchmark_code = '120716' AND b.parsed_date <= ms.entry_date ORDER BY b.parsed_date DESC LIMIT 1),
      (SELECT be.earliest_nav FROM bench_earliest be WHERE be.benchmark_code = '120716' LIMIT 1)
    ) AS start_bench_nav
  FROM m_synth ms
),
calc_rows AS (
  SELECT
    'msfl'::text AS source,
    mw.report_id,
    ('mh:' || mw.mh_id::text) AS holding_key,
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
    GREATEST(1, mw.as_of_parsed - mw.entry_date)::integer AS holding_days,
    CASE
      WHEN mw.invested_value > 0 AND mw.current_value > 0 AND GREATEST(1, mw.as_of_parsed - mw.entry_date) >= 30 THEN
        ROUND(((POWER(mw.current_value / mw.invested_value, 365.0 / GREATEST(1, mw.as_of_parsed - mw.entry_date)) - 1.0) * 100.0)::numeric, 2)::double precision
      ELSE ROUND(mw.absolute_return::numeric, 2)::double precision
    END AS annualised_cagr,
    CASE
      WHEN mw.invested_value > 0 AND mw.current_value > 0 AND GREATEST(1, mw.as_of_parsed - mw.entry_date) >= 30 THEN
        ROUND(((POWER(mw.current_value / mw.invested_value, 365.0 / GREATEST(1, mw.as_of_parsed - mw.entry_date)) - 1.0) * 100.0)::numeric, 2)::double precision
      ELSE ROUND(mw.absolute_return::numeric, 2)::double precision
    END AS portfolio_xirr,
    CASE
      WHEN mw.start_bench_nav > 0 AND mw.end_bench_nav > 0 THEN
        ROUND(
          (CASE
            WHEN GREATEST(1, mw.as_of_parsed - mw.entry_date) < 30
              THEN ((mw.end_bench_nav - mw.start_bench_nav) / mw.start_bench_nav) * 100.0
            WHEN GREATEST(1, mw.as_of_parsed - mw.entry_date) <= 365
              THEN (((mw.end_bench_nav - mw.start_bench_nav) / mw.start_bench_nav) * 100.0 * 365.0) / GREATEST(1, mw.as_of_parsed - mw.entry_date)
            ELSE (POWER(mw.end_bench_nav / mw.start_bench_nav, 365.0 / GREATEST(1, mw.as_of_parsed - mw.entry_date)) - 1.0) * 100.0
          END)::numeric, 2
        )::double precision
      ELSE NULL
    END AS benchmark_cagr,
    CASE
      WHEN mw.start_bench_nav > 0 AND mw.end_bench_nav > 0 THEN
        ROUND(
          (CASE
            WHEN GREATEST(1, mw.as_of_parsed - mw.entry_date) < 30
              THEN ((mw.end_bench_nav - mw.start_bench_nav) / mw.start_bench_nav) * 100.0
            ELSE (POWER(mw.end_bench_nav / mw.start_bench_nav, 365.0 / GREATEST(1, mw.as_of_parsed - mw.entry_date)) - 1.0) * 100.0
          END)::numeric, 2
        )::double precision
      ELSE NULL
    END AS benchmark_xirr,
    mw.current_price AS current_nav
  FROM m_with_bench mw
)
SELECT
  ar.source,
  ar.report_id,
  ar.holding_key,
  ar.member_id,
  ar.scheme_id,
  ar.scheme_code,
  ar.folio_no,
  ar.holding_type,
  ar.benchmark_code,
  ar.as_of_date,
  ROUND(ar.invested_value::numeric, 2)::double precision AS invested_value,
  ROUND(ar.current_value::numeric, 2)::double precision AS current_value,
  ROUND(ar.gain::numeric, 2)::double precision AS gain,
  ROUND(ar.absolute_return::numeric, 2)::double precision AS absolute_return,
  ar.holding_days,
  ar.annualised_cagr,
  ar.portfolio_xirr,
  ar.benchmark_cagr,
  ar.benchmark_xirr,
  ROUND((ar.portfolio_xirr - COALESCE(ar.benchmark_xirr, ar.portfolio_xirr))::numeric, 2)::double precision AS alpha,
  ar.current_nav
FROM calc_rows ar

);
--> statement-breakpoint
CREATE MATERIALIZED VIEW IF NOT EXISTS "portfolio"."mv_all_holdings_metrics" AS (
WITH -- 4) Watchlist & 5) Benchmarks
wb_calc AS (
  SELECT
    'watchlist'::text AS source,
    0::integer AS report_id,
    ('wl:' || ws.id::text) AS holding_key,
    NULL::integer AS member_id,
    ws.id AS scheme_id,
    ws.scheme_code AS scheme_code,
    NULL::text AS folio_no,
    COALESCE(ws.instrument_type, ws.scheme_type, 'mutual_fund') AS holding_type,
    COALESCE(ws.benchmark_code, '120716')::text AS benchmark_code,
    COALESCE(tr.latest_date, '') AS as_of_date,
    0::double precision AS invested_value,
    0::double precision AS current_value,
    0::double precision AS gain,
    COALESCE(tr.return_1y, 0)::double precision AS absolute_return,
    COALESCE(ln.total_points, 0)::integer AS holding_days,
    COALESCE(tr.cagr_si, 0)::double precision AS annualised_cagr,
    COALESCE(tr.cagr_si, 0)::double precision AS portfolio_xirr,
    btr.cagr_si AS benchmark_cagr,
    btr.cagr_si AS benchmark_xirr,
    COALESCE(tr.latest_nav, 0)::double precision AS current_nav
  FROM portfolio.watchlist_schemes ws
  LEFT JOIN portfolio.mv_all_trailing_returns tr
    ON tr.source = 'watchlist' AND tr.scheme_code = ws.scheme_code
  LEFT JOIN portfolio.mv_all_latest_nav ln
    ON ln.source = 'watchlist' AND ln.scheme_code = ws.scheme_code
  LEFT JOIN portfolio.mv_all_trailing_returns btr
    ON btr.source = 'benchmark' AND btr.scheme_code = COALESCE(ws.benchmark_code, '120716')
  UNION ALL
  SELECT
    'benchmark'::text AS source,
    0::integer AS report_id,
    ('bm:' || bm.benchmark_code) AS holding_key,
    NULL::integer AS member_id,
    NULL::integer AS scheme_id,
    bm.benchmark_code AS scheme_code,
    NULL::text AS folio_no,
    'benchmark'::text AS holding_type,
    bm.benchmark_code AS benchmark_code,
    COALESCE(tr.latest_date, '') AS as_of_date,
    0::double precision AS invested_value,
    0::double precision AS current_value,
    0::double precision AS gain,
    COALESCE(tr.return_1y, 0)::double precision AS absolute_return,
    COALESCE(ln.total_points, 0)::integer AS holding_days,
    COALESCE(tr.cagr_si, 0)::double precision AS annualised_cagr,
    COALESCE(tr.cagr_si, 0)::double precision AS portfolio_xirr,
    tr.cagr_si AS benchmark_cagr,
    tr.cagr_si AS benchmark_xirr,
    COALESCE(tr.latest_nav, 0)::double precision AS current_nav
  FROM portfolio.benchmark_nav_cache_meta bm
  LEFT JOIN portfolio.mv_all_trailing_returns tr
    ON tr.source = 'benchmark' AND tr.scheme_code = bm.benchmark_code
  LEFT JOIN portfolio.mv_all_latest_nav ln
    ON ln.source = 'benchmark' AND ln.scheme_code = bm.benchmark_code
)
SELECT * FROM portfolio.mv_mf_holdings_metrics
UNION ALL
SELECT * FROM portfolio.mv_zerodha_holdings_metrics
UNION ALL
SELECT * FROM portfolio.mv_msfl_holdings_metrics
UNION ALL
SELECT
  wb.source,
  wb.report_id,
  wb.holding_key,
  wb.member_id,
  wb.scheme_id,
  wb.scheme_code,
  wb.folio_no,
  wb.holding_type,
  wb.benchmark_code,
  wb.as_of_date,
  ROUND(wb.invested_value::numeric, 2)::double precision AS invested_value,
  ROUND(wb.current_value::numeric, 2)::double precision AS current_value,
  ROUND(wb.gain::numeric, 2)::double precision AS gain,
  ROUND(wb.absolute_return::numeric, 2)::double precision AS absolute_return,
  wb.holding_days,
  wb.annualised_cagr,
  wb.portfolio_xirr,
  wb.benchmark_cagr,
  wb.benchmark_xirr,
  ROUND((wb.portfolio_xirr - COALESCE(wb.benchmark_xirr, wb.portfolio_xirr))::numeric, 2)::double precision AS alpha,
  wb.current_nav
FROM wb_calc wb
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
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_holdings_metrics_uq" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source", "report_id", "holding_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_holdings_metrics_scheme_idx" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source", "scheme_code", "report_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_holdings_metrics_source_report_idx" ON "portfolio"."mv_all_holdings_metrics" USING btree ("source", "report_id");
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
--> statement-breakpoint
ANALYZE "portfolio"."mv_all_holdings_metrics";

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_mf_holdings_metrics_uq" ON "portfolio"."mv_mf_holdings_metrics" USING btree ("report_id", "holding_key");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_zerodha_holdings_metrics_uq" ON "portfolio"."mv_zerodha_holdings_metrics" USING btree ("report_id", "holding_key");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_msfl_holdings_metrics_uq" ON "portfolio"."mv_msfl_holdings_metrics" USING btree ("report_id", "holding_key");
--> statement-breakpoint
