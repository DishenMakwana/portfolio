import type { MvTelemetrySortField } from "@/types/queueMonitor";

export const MV_TELEMETRY_SORT_FIELDS: readonly MvTelemetrySortField[] = [
  "viewName",
  "triggerSource",
  "rowCount",
  "lastDurationMs",
  "lastRefreshedAt",
  "status",
] as const;

export const MV_TIER_MAP: Readonly<Record<string, string>> = {
  mv_all_52w_range: "T1",
  mv_all_latest_nav: "T1",
  mv_all_rolling_summary: "T1",
  mv_all_yoy_returns: "T1",
  mv_all_rolling_series: "T1",
  mv_all_trailing_returns: "T2",
  mv_all_advanced_ratios: "T2",
  mv_all_fy_performance: "T2",
  mv_all_allocation_breakdown: "T2",
  mv_all_audit_reconciliation: "T2",
  mv_all_look_through_holdings: "T2",
  mv_all_scheme_daily_returns: "T2",
  mv_all_journey_daily: "T2",
  mv_mf_holdings_metrics: "T2",
  mv_zerodha_holdings_metrics: "T2",
  mv_msfl_holdings_metrics: "T2",
  mv_all_holdings_metrics: "T2",
  mv_all_tax_harvesting_lots: "T2",
  mv_all_fund_overlap_pairs: "T3",
  mv_all_portfolio_summary: "T3",
  mv_all_portfolio_risk_metrics: "T3",
  mv_all_switch_advisor: "T3",
  mv_all_nifty_trajectory: "T4",
} as const;
