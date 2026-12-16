CREATE MATERIALIZED VIEW "portfolio"."mv_all_journey_scheme_daily" AS (
WITH tx_clean AS (
  SELECT
    s.scheme_code_api AS scheme_code,
    CASE WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$' THEN t.date::date ELSE to_date(t.date, 'DD-MM-YYYY') END AS tx_date,
    CASE
      WHEN upper(COALESCE(t.transaction_type, t.type, '')) ~ '(PURCHASE|SIP|SWITCH IN|BUY|ADD|REINVEST|ALLOT)' THEN ABS(COALESCE(t.units, 0))
      WHEN upper(COALESCE(t.transaction_type, t.type, '')) ~ '(REDEMPTION|SELL|SWITCH OUT|SWP|WITHDRAW)' THEN -ABS(COALESCE(t.units, 0))
      ELSE 0
    END AS signed_units,
    CASE
      WHEN upper(COALESCE(t.transaction_type, t.type, '')) ~ '(PURCHASE|SIP|SWITCH IN|BUY|ADD|REINVEST|ALLOT)' THEN ABS(COALESCE(t.amount, 0) + COALESCE(t.stamp_duty, 0))
      ELSE 0
    END AS inflow_amt,
    CASE
      WHEN upper(COALESCE(t.transaction_type, t.type, '')) ~ '(REDEMPTION|SELL|SWITCH OUT|SWP|WITHDRAW)' THEN ABS(COALESCE(t.amount, 0) + COALESCE(t.stamp_duty, 0))
      ELSE 0
    END AS outflow_amt
  FROM portfolio.transactions t
  INNER JOIN portfolio.schemes s ON s.id = t.scheme_id
  WHERE s.scheme_code_api IS NOT NULL
),
scheme_bounds AS (
  SELECT
    scheme_code,
    MIN(tx_date) AS first_tx_date,
    CURRENT_DATE AS max_date
  FROM tx_clean
  GROUP BY scheme_code
),
scheme_calendar AS (
  SELECT
    sb.scheme_code,
    generate_series(sb.first_tx_date, sb.max_date, interval '1 day')::date AS point_date
  FROM scheme_bounds sb
),
daily_tx AS (
  SELECT
    scheme_code,
    tx_date,
    SUM(signed_units)::double precision AS signed_units,
    SUM(inflow_amt)::double precision AS inflow_amt,
    SUM(outflow_amt)::double precision AS outflow_amt
  FROM tx_clean
  GROUP BY scheme_code, tx_date
),
nav_parsed AS (
  SELECT
    scheme_code,
    CASE WHEN date ~ '^\d{4}-\d{2}-\d{2}$' THEN date::date ELSE to_date(date, 'DD-MM-YYYY') END AS nav_date,
    MAX(nav)::double precision AS nav
  FROM portfolio.scheme_nav_history
  WHERE nav > 0 AND scheme_code IN (SELECT scheme_code FROM scheme_bounds)
  GROUP BY scheme_code, CASE WHEN date ~ '^\d{4}-\d{2}-\d{2}$' THEN date::date ELSE to_date(date, 'DD-MM-YYYY') END
),
joined AS (
  SELECT
    sc.scheme_code,
    sc.point_date,
    SUM(COALESCE(dt.signed_units, 0)) OVER (PARTITION BY sc.scheme_code ORDER BY sc.point_date ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cum_units,
    SUM(COALESCE(dt.inflow_amt, 0)) OVER (PARTITION BY sc.scheme_code ORDER BY sc.point_date ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cum_inflow,
    SUM(COALESCE(dt.outflow_amt, 0)) OVER (PARTITION BY sc.scheme_code ORDER BY sc.point_date ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cum_outflow,
    np.nav AS raw_nav,
    COUNT(np.nav) OVER (PARTITION BY sc.scheme_code ORDER BY sc.point_date ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS nav_grp
  FROM scheme_calendar sc
  LEFT JOIN daily_tx dt ON dt.scheme_code = sc.scheme_code AND dt.tx_date = sc.point_date
  LEFT JOIN nav_parsed np ON np.scheme_code = sc.scheme_code AND np.nav_date = sc.point_date
)
SELECT
  scheme_code,
  point_date::text AS point_date,
  cum_units::double precision AS cum_units,
  cum_inflow::double precision AS cum_inflow,
  cum_outflow::double precision AS cum_outflow,
  COALESCE(MAX(raw_nav) OVER (PARTITION BY scheme_code, nav_grp), 0)::double precision AS nav
FROM joined
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_journey_scheme_daily_uidx" ON "portfolio"."mv_all_journey_scheme_daily" ("scheme_code", "point_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mv_all_journey_scheme_daily_date_idx" ON "portfolio"."mv_all_journey_scheme_daily" ("point_date");
