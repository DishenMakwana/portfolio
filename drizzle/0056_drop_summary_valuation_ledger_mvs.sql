DROP MATERIALIZED VIEW "portfolio"."mv_all_portfolio_summary_ledger";--> statement-breakpoint
DROP MATERIALIZED VIEW "portfolio"."mv_all_valuation_ledger";--> statement-breakpoint
DROP MATERIALIZED VIEW "portfolio"."mv_all_investment_journey";--> statement-breakpoint
CREATE MATERIALIZED VIEW "portfolio"."mv_all_investment_journey" AS (
WITH tx_clean AS (
  SELECT
    t.scheme_id,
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
bounds AS (
  SELECT
    COALESCE(MIN(tx_date), CURRENT_DATE) AS min_date,
    CURRENT_DATE AS max_date
  FROM tx_clean
),
calendar AS (
  SELECT generate_series(b.min_date, b.max_date, interval '1 day')::date AS point_date
  FROM bounds b
),
daily_flows AS (
  SELECT
    tx_date,
    SUM(inflow_amt)::double precision AS daily_inflow,
    SUM(outflow_amt)::double precision AS daily_outflow
  FROM tx_clean
  GROUP BY tx_date
),
scheme_daily_units AS (
  SELECT
    c.point_date,
    sc.scheme_code,
    SUM(COALESCE(tc.signed_units, 0)) OVER (
      PARTITION BY sc.scheme_code
      ORDER BY c.point_date
      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS cum_units
  FROM (SELECT DISTINCT scheme_code FROM tx_clean) sc
  CROSS JOIN calendar c
  LEFT JOIN (
    SELECT scheme_code, tx_date, SUM(signed_units) AS signed_units
    FROM tx_clean
    GROUP BY scheme_code, tx_date
  ) tc ON tc.scheme_code = sc.scheme_code AND tc.tx_date = c.point_date
),
nav_parsed AS (
  SELECT
    scheme_code,
    CASE WHEN date ~ '^\d{4}-\d{2}-\d{2}$' THEN date::date ELSE to_date(date, 'DD-MM-YYYY') END AS nav_date,
    MAX(nav)::double precision AS nav
  FROM portfolio.scheme_nav_history
  WHERE nav > 0 AND scheme_code IN (SELECT DISTINCT scheme_code FROM tx_clean)
  GROUP BY scheme_code, CASE WHEN date ~ '^\d{4}-\d{2}-\d{2}$' THEN date::date ELSE to_date(date, 'DD-MM-YYYY') END
),
joined_nav AS (
  SELECT
    sdu.point_date,
    sdu.scheme_code,
    sdu.cum_units,
    np.nav AS raw_nav,
    COUNT(np.nav) OVER (
      PARTITION BY sdu.scheme_code
      ORDER BY sdu.point_date
      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS nav_grp
  FROM scheme_daily_units sdu
  LEFT JOIN nav_parsed np
    ON np.scheme_code = sdu.scheme_code AND np.nav_date = sdu.point_date
),
valued AS (
  SELECT
    point_date,
    cum_units,
    COALESCE(MAX(raw_nav) OVER (PARTITION BY scheme_code, nav_grp), 0)::double precision AS nav
  FROM joined_nav
),
daily_mv AS (
  SELECT
    point_date,
    SUM(cum_units * nav)::double precision AS market_value
  FROM valued
  WHERE cum_units > 0.0001
  GROUP BY point_date
)
SELECT
  c.point_date::text AS point_date,
  ROUND(COALESCE(dm.market_value, 0)::numeric, 2)::double precision AS market_value,
  ROUND(SUM(COALESCE(df.daily_inflow, 0) - COALESCE(df.daily_outflow, 0)) OVER (
    ORDER BY c.point_date
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  )::numeric, 2)::double precision AS net_investment,
  ROUND(COALESCE(df.daily_inflow, 0)::numeric, 2)::double precision AS daily_inflow,
  ROUND(COALESCE(df.daily_outflow, 0)::numeric, 2)::double precision AS daily_outflow
FROM calendar c
LEFT JOIN daily_mv dm ON dm.point_date = c.point_date
LEFT JOIN daily_flows df ON df.tx_date = c.point_date
ORDER BY c.point_date ASC
);