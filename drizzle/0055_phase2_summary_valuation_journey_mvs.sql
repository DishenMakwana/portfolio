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
);--> statement-breakpoint
CREATE MATERIALIZED VIEW "portfolio"."mv_all_portfolio_summary_ledger" AS (
WITH active_holdings AS (
  SELECT
    MIN(hs.id)::integer AS holding_id,
    hs.report_id,
    hs.member_id,
    hs.scheme_id,
    MAX(COALESCE(hs.folio_no, '')) AS folio_no,
    regexp_replace(upper(trim(COALESCE(hs.folio_no, ''))), '[^A-Z0-9]', '', 'g') AS clean_folio,
    SUM(COALESCE(hs.balance_units, 0))::double precision AS balance_units,
    SUM(COALESCE(hs.current_value, 0))::double precision AS current_value,
    SUM(COALESCE(hs.purchase_value, 0))::double precision AS purchase_value,
    MAX(
      CASE
        WHEN r.as_of_date ~ '^\d{4}-\d{2}-\d{2}$' THEN r.as_of_date::date
        ELSE to_date(r.as_of_date, 'DD-MM-YYYY')
      END
    ) AS as_of_date
  FROM portfolio.holdings_snapshot hs
  INNER JOIN portfolio.reports r ON r.id = hs.report_id
  WHERE hs.member_id IS NOT NULL AND hs.scheme_id IS NOT NULL
  GROUP BY hs.report_id, hs.member_id, hs.scheme_id, regexp_replace(upper(trim(COALESCE(hs.folio_no, ''))), '[^A-Z0-9]', '', 'g')
),
tx_norm AS (
  SELECT
    t.id,
    t.member_id,
    t.scheme_id,
    COALESCE(t.folio_no, '') AS folio_no,
    regexp_replace(upper(trim(COALESCE(t.folio_no, ''))), '[^A-Z0-9]', '', 'g') AS clean_folio,
    CASE
      WHEN t.date ~ '^\d{4}-\d{2}-\d{2}$' THEN t.date::date
      ELSE to_date(t.date, 'DD-MM-YYYY')
    END AS tx_date,
    upper(trim(COALESCE(t.transaction_type, t.type, ''))) AS tx_type,
    (COALESCE(t.amount, 0) + COALESCE(t.stamp_duty, 0))::double precision AS gross_amount
  FROM portfolio.transactions t
  WHERE t.member_id IS NOT NULL AND t.scheme_id IS NOT NULL
),
tx_agg AS (
  SELECT
    r.id AS report_id,
    tn.member_id,
    tn.scheme_id,
    tn.clean_folio,
    MAX(tn.folio_no) AS folio_no,
    SUM(CASE WHEN tn.tx_type ~ '(SWITCH IN|SWITCH_IN)' THEN ABS(tn.gross_amount) ELSE 0 END) AS switch_in_amount,
    SUM(CASE WHEN tn.tx_type ~ '(PURCHASE|SIP|BUY|ADD|REINVEST|ALLOT)' AND tn.tx_type !~ '(SWITCH|STP)' THEN ABS(tn.gross_amount) ELSE 0 END) AS purchase_amount,
    SUM(CASE WHEN tn.tx_type ~ '(SWITCH OUT|SWITCH_OUT)' THEN ABS(tn.gross_amount) ELSE 0 END) AS switch_out_amount,
    SUM(CASE WHEN tn.tx_type ~ '(REDEMPTION|SELL|SWP|WITHDRAW)' AND tn.tx_type !~ '(SWITCH|STP)' THEN ABS(tn.gross_amount) ELSE 0 END) AS redemption_amount,
    ARRAY_AGG(
      CASE
        WHEN tn.tx_type ~ '(PURCHASE|SIP|BUY|ADD|REINVEST|ALLOT|SWITCH IN|SWITCH_IN)' THEN -ABS(tn.gross_amount)
        WHEN tn.tx_type ~ '(REDEMPTION|SELL|SWP|WITHDRAW|SWITCH OUT|SWITCH_OUT)' THEN ABS(tn.gross_amount)
        ELSE 0
      END
      ORDER BY tn.tx_date, tn.id
    ) FILTER (WHERE tn.tx_type !~ '^(SYSTEMATIC TRANSFER|STP)') AS cf_amounts,
    ARRAY_AGG(tn.tx_date ORDER BY tn.tx_date, tn.id)
      FILTER (WHERE tn.tx_type !~ '^(SYSTEMATIC TRANSFER|STP)') AS cf_dates
  FROM portfolio.reports r
  CROSS JOIN tx_norm tn
  WHERE tn.tx_date <= (
    CASE WHEN r.as_of_date ~ '^\d{4}-\d{2}-\d{2}$' THEN r.as_of_date::date ELSE to_date(r.as_of_date, 'DD-MM-YYYY') END
  )
  GROUP BY r.id, tn.member_id, tn.scheme_id, tn.clean_folio
),
combined AS (
  SELECT
    COALESCE(ah.report_id, ta.report_id) AS report_id,
    COALESCE(ah.member_id, ta.member_id) AS member_id,
    COALESCE(ah.scheme_id, ta.scheme_id) AS scheme_id,
    COALESCE(NULLIF(ah.folio_no, ''), ta.folio_no, '') AS folio_no,
    COALESCE(ah.holding_id, 0) AS holding_id,
    COALESCE(ah.balance_units, 0)::double precision AS balance_units,
    COALESCE(ta.purchase_amount, 0)::double precision AS purchase_amount,
    COALESCE(ta.switch_in_amount, 0)::double precision AS switch_in_amount,
    COALESCE(ta.redemption_amount, 0)::double precision AS redemption_amount,
    COALESCE(ta.switch_out_amount, 0)::double precision AS switch_out_amount,
    COALESCE(ah.current_value, 0)::double precision AS current_value,
    COALESCE(ah.purchase_value, 0)::double precision AS open_cost_value,
    ah.as_of_date,
    ta.cf_amounts,
    ta.cf_dates
  FROM active_holdings ah
  FULL OUTER JOIN tx_agg ta
    ON ah.report_id = ta.report_id
   AND ah.member_id = ta.member_id
   AND ah.scheme_id = ta.scheme_id
   AND ah.clean_folio = ta.clean_folio
)
SELECT
  c.report_id,
  c.member_id,
  COALESCE(fm.name, 'Unknown Member') AS member_name,
  fm.pan AS member_pan,
  (upper(COALESCE(fm.account_status, '')) = 'DECEASED' OR fm.name = 'SHAILESH RAMJIBHAI MAKWANA') AS is_deceased,
  c.scheme_id,
  COALESCE(s.name, '') AS scheme_name,
  CASE
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(liquid|ultra short|overnight|money market|savings fund|low duration)' THEN 'Liquid and Ultra Short'
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(hybrid|multi asset|equity & debt|balanced|arbitrage|dynamic asset|ulis|unit linked|insurance|ulip)' THEN 'Hybrid'
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(debt|credit risk|medium term|short term|short duration|gilt|bond|floater|banking & psu|corporate bond)' THEN 'Debt'
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(gold|silver|commodity)' THEN 'Commodity'
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(solution|children|retirement)' THEN 'Solution Oriented'
    ELSE 'Equity'
  END AS asset_class,
  c.folio_no,
  c.holding_id,
  c.balance_units,
  ROUND(c.purchase_amount::numeric, 2)::double precision AS purchase_amount,
  ROUND(c.switch_in_amount::numeric, 2)::double precision AS switch_in_amount,
  ROUND(c.redemption_amount::numeric, 2)::double precision AS redemption_amount,
  ROUND(c.switch_out_amount::numeric, 2)::double precision AS switch_out_amount,
  ROUND(c.current_value::numeric, 2)::double precision AS current_value,
  ROUND(((c.redemption_amount + c.switch_out_amount) - GREATEST(0, (c.purchase_amount + c.switch_in_amount) - c.open_cost_value))::numeric, 2)::double precision AS realized_gain,
  ROUND((c.current_value - c.open_cost_value)::numeric, 2)::double precision AS unrealized_gain,
  ROUND(((c.current_value + c.redemption_amount + c.switch_out_amount) - (c.purchase_amount + c.switch_in_amount))::numeric, 2)::double precision AS total_gain,
  CASE
    WHEN (c.purchase_amount + c.switch_in_amount) > 0
      THEN ROUND((((c.current_value + c.redemption_amount + c.switch_out_amount - (c.purchase_amount + c.switch_in_amount)) / (c.purchase_amount + c.switch_in_amount)) * 100.0)::numeric, 2)::double precision
    ELSE 0::double precision
  END AS abs_return,
  CASE
    WHEN c.cf_amounts IS NOT NULL AND array_length(c.cf_amounts, 1) >= 1 THEN
      portfolio.calc_xirr(
        CASE WHEN c.current_value > 0 AND c.as_of_date IS NOT NULL THEN c.cf_amounts || ARRAY[c.current_value] ELSE c.cf_amounts END,
        CASE WHEN c.current_value > 0 AND c.as_of_date IS NOT NULL THEN c.cf_dates || ARRAY[c.as_of_date] ELSE c.cf_dates END
      )
    ELSE 0::double precision
  END AS xirr,
  (c.balance_units <= 0.0001) AS is_sold,
  (c.balance_units <= 0.0001 AND c.current_value <= 0.01) AS is_zero_balance
FROM combined c
LEFT JOIN portfolio.family_members fm ON fm.id = c.member_id
LEFT JOIN portfolio.schemes s ON s.id = c.scheme_id
);--> statement-breakpoint
CREATE MATERIALIZED VIEW "portfolio"."mv_all_valuation_ledger" AS (
WITH open_lots AS (
  SELECT
    r.id AS report_id,
    CASE WHEN r.as_of_date ~ '^\d{4}-\d{2}-\d{2}$' THEN r.as_of_date::date ELSE to_date(r.as_of_date, 'DD-MM-YYYY') END AS as_of_date,
    t.member_id,
    t.scheme_id,
    regexp_replace(upper(trim(COALESCE(t.folio_no, ''))), '[^A-Z0-9]', '', 'g') AS clean_folio,
    CASE WHEN t.tx_date ~ '^\d{4}-\d{2}-\d{2}$' THEN t.tx_date::date ELSE to_date(t.tx_date, 'DD-MM-YYYY') END AS tx_date_parsed,
    t.cost_value
  FROM portfolio.reports r
  CROSS JOIN portfolio.mv_all_tax_harvesting_lots t
  WHERE t.source = 'mf' AND t.remaining_units > 0.0001
),
lot_agg AS (
  SELECT
    report_id,
    member_id,
    scheme_id,
    clean_folio,
    SUM(cost_value)::double precision AS fifo_purchase_value,
    CASE
      WHEN SUM(cost_value) > 0 THEN ROUND((SUM(cost_value * GREATEST(1, as_of_date - tx_date_parsed)) / SUM(cost_value))::numeric)::integer
      ELSE 0
    END AS weighted_holding_days
  FROM open_lots
  GROUP BY report_id, member_id, scheme_id, clean_folio
)
SELECT
  hs.report_id,
  hs.member_id,
  COALESCE(fm.name, 'Unknown Member') AS member_name,
  fm.pan AS member_pan,
  hs.scheme_id,
  COALESCE(s.name, '') AS scheme_name,
  COALESCE(s.category, '') AS category,
  CASE
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(liquid|ultra short|overnight|money market|savings fund|low duration)' THEN 'Liquid and Ultra Short'
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(hybrid|multi asset|equity & debt|balanced|arbitrage|dynamic asset|ulis|unit linked|insurance|ulip)' THEN 'Hybrid'
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(debt|credit risk|medium term|short term|short duration|gilt|bond|floater|banking & psu|corporate bond)' THEN 'Debt'
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(gold|silver|commodity)' THEN 'Commodity'
    WHEN lower(COALESCE(s.category, '') || ' ' || COALESCE(s.name, '')) ~ '(solution|children|retirement)' THEN 'Solution Oriented'
    ELSE 'Equity'
  END AS asset_class,
  COALESCE(hs.folio_no, '') AS folio_no,
  hs.id AS holding_id,
  hs.balance_units,
  CASE WHEN hs.balance_units > 0 THEN ROUND((COALESCE(la.fifo_purchase_value, hs.purchase_value) / hs.balance_units)::numeric, 4)::double precision ELSE 0 END AS purchase_nav,
  COALESCE(hs.current_nav, 0)::double precision AS current_nav,
  ROUND(COALESCE(la.fifo_purchase_value, hs.purchase_value)::numeric, 2)::double precision AS purchase_value,
  ROUND(hs.current_value::numeric, 2)::double precision AS current_value,
  ROUND((hs.current_value - COALESCE(la.fifo_purchase_value, hs.purchase_value))::numeric, 2)::double precision AS gain,
  COALESCE(la.weighted_holding_days, hm.holding_days, hs.holding_days, 0) AS holding_days,
  COALESCE(hm.absolute_return, hs.absolute_return, 0)::double precision AS abs_return,
  COALESCE(hm.annualised_cagr, hs.cagr, 0)::double precision AS cagr,
  COALESCE(hm.portfolio_xirr, hs.cagr, 0)::double precision AS xirr
FROM portfolio.holdings_snapshot hs
LEFT JOIN portfolio.family_members fm ON fm.id = hs.member_id
LEFT JOIN portfolio.schemes s ON s.id = hs.scheme_id
LEFT JOIN lot_agg la
  ON la.report_id = hs.report_id
 AND la.member_id = hs.member_id
 AND la.scheme_id = hs.scheme_id
 AND la.clean_folio = regexp_replace(upper(trim(COALESCE(hs.folio_no, ''))), '[^A-Z0-9]', '', 'g')
LEFT JOIN portfolio.mv_all_holdings_metrics hm
  ON hm.source = 'mf'
 AND hm.report_id = hs.report_id
 AND hm.member_id = hs.member_id
 AND hm.scheme_id = hs.scheme_id
 AND regexp_replace(upper(trim(COALESCE(hm.folio_no, ''))), '[^A-Z0-9]', '', 'g') = regexp_replace(upper(trim(COALESCE(hs.folio_no, ''))), '[^A-Z0-9]', '', 'g')
WHERE hs.balance_units > 0
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_portfolio_summary_ledger_uidx" ON "portfolio"."mv_all_portfolio_summary_ledger" ("report_id", "member_id", "scheme_id", "folio_no");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_valuation_ledger_uidx" ON "portfolio"."mv_all_valuation_ledger" ("report_id", "member_id", "scheme_id", "folio_no");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mv_all_investment_journey_uidx" ON "portfolio"."mv_all_investment_journey" ("point_date");
