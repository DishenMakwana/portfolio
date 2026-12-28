import { db } from "@/db/db";
import { sql } from "drizzle-orm";
import { getGlobalCache, sharePendingRead } from "@/lib/cacheRegistry";
import type {
  AdvancedRatiosMvRow,
  AllocationBreakdownMvRow,
  AuditReconciliationMvRow,
  FyPerformanceMvRow,
  HoldingMetricsMvRow,
  LatestNavMvRow,
  MvNavSource,
  PortfolioRiskMetricsMvRow,
  PortfolioSummaryMvRow,
  RollingSeriesMvRow,
  RollingSummaryMvRow,
  TaxHarvestingLotMvRow,
  NiftyTrajectoryMvRow,
  TrailingReturnsMvRow,
  LookThroughHoldingMvRow,
  SchemeDailyReturnMvRow,
} from "@/types/overview";

const DB_SCHEMA = process.env.DB_SCHEMA || "portfolio";
const pendingPortfolioSummary = getGlobalCache<
  string,
  Promise<PortfolioSummaryMvRow[]>
>("mvMetrics:portfolioSummary:pending");
const pendingRollingSeries = getGlobalCache<
  string,
  Promise<RollingSeriesMvRow[]>
>("mvMetrics:rollingSeries:pending");
const pendingRollingSummary = getGlobalCache<
  string,
  Promise<RollingSummaryMvRow[]>
>("mvMetrics:rollingSummary:pending");

export function clearPendingMvReads(viewName: string): void {
  if (viewName === "mv_all_portfolio_summary") pendingPortfolioSummary.clear();
  if (viewName === "mv_all_rolling_series") pendingRollingSeries.clear();
  if (viewName === "mv_all_rolling_summary") pendingRollingSummary.clear();
}

export async function getLatestNavFromMv(
  source: MvNavSource,
  schemeCode: string
): Promise<LatestNavMvRow | null> {
  try {
    const res = await db.execute<LatestNavMvRow>(
      sql`SELECT
        source,
        scheme_code AS "schemeCode",
        latest_nav AS "latestNav",
        latest_date AS "latestDate",
        prev_nav AS "prevNav",
        prev_date AS "prevDate",
        one_day_change_pct AS "oneDayChangePct",
        first_nav AS "firstNav",
        first_nav_date AS "firstNavDate",
        total_points AS "totalPoints"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_latest_nav
      WHERE source = ${source} AND scheme_code = ${schemeCode}
      LIMIT 1`
    );
    return res.rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function getTrailingReturnsFromMv(
  source: MvNavSource,
  schemeCode: string
): Promise<TrailingReturnsMvRow | null> {
  try {
    const res = await db.execute<TrailingReturnsMvRow>(
      sql`SELECT
        source,
        scheme_code AS "schemeCode",
        latest_nav AS "latestNav",
        latest_date AS "latestDate",
        return_1m AS "return1m",
        return_3m AS "return3m",
        return_6m AS "return6m",
        return_1y AS "return1y",
        cagr_3y AS "cagr3y",
        cagr_5y AS "cagr5y",
        cagr_si AS "cagrSi"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_trailing_returns
      WHERE source = ${source} AND scheme_code = ${schemeCode}
      LIMIT 1`
    );
    return res.rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function getAdvancedRatiosFromMv(
  source: MvNavSource,
  schemeCode: string
): Promise<AdvancedRatiosMvRow | null> {
  try {
    const res = await db.execute<AdvancedRatiosMvRow>(
      sql`SELECT
        source,
        scheme_code AS "schemeCode",
        mean,
        std_dev AS "stdDev",
        beta,
        alpha,
        sharpe,
        sortino
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_advanced_ratios
      WHERE source = ${source} AND scheme_code = ${schemeCode}
      LIMIT 1`
    );
    return res.rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function getHoldingsMetricsFromMv(
  source: MvNavSource,
  reportId: number = 0
): Promise<Map<string, HoldingMetricsMvRow>> {
  const map = new Map<string, HoldingMetricsMvRow>();
  try {
    const res = await db.execute<HoldingMetricsMvRow>(
      sql`SELECT
        source,
        report_id AS "reportId",
        holding_key AS "holdingKey",
        member_id AS "memberId",
        scheme_id AS "schemeId",
        scheme_code AS "schemeCode",
        folio_no AS "folioNo",
        holding_type AS "holdingType",
        benchmark_code AS "benchmarkCode",
        as_of_date AS "asOfDate",
        invested_value AS "investedValue",
        current_value AS "currentValue",
        gain,
        absolute_return AS "absoluteReturn",
        holding_days AS "holdingDays",
        annualised_cagr AS "annualisedCagr",
        portfolio_xirr AS "portfolioXirr",
        benchmark_cagr AS "benchmarkCagr",
        benchmark_xirr AS "benchmarkXirr",
        alpha,
        ath_nav AS "athNav",
        ath_date AS "athDate",
        ath_correction_pct AS "athCorrectionPct",
        high_52w_nav AS "high52wNav",
        low_52w_nav AS "low52wNav"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_holdings_metrics
      WHERE source = ${source} AND report_id = ${reportId}`
    );
    for (const row of res.rows) {
      map.set(row.holdingKey, row);
    }
    return map;
  } catch {
    return map;
  }
}

export async function getPortfolioSummaryFromMv(
  source: MvNavSource,
  reportId: number
): Promise<PortfolioSummaryMvRow[]> {
  const rows = await sharePendingRead(
    pendingPortfolioSummary,
    JSON.stringify([source, reportId]),
    async () => {
      try {
        const res = await db.execute<PortfolioSummaryMvRow>(
          sql`SELECT
        source,
        report_id AS "reportId",
        member_id AS "memberId",
        as_of_date AS "asOfDate",
        active_count AS "activeCount",
        invested_value AS "investedValue",
        current_value AS "currentValue",
        gain,
        abs_return_pct AS "absReturnPct",
        weighted_holding_days AS "weightedHoldingDays",
        derived_cagr AS "derivedCagr",
        portfolio_xirr AS "portfolioXirr",
        benchmark_cagr AS "benchmarkCagr",
        benchmark_xirr AS "benchmarkXirr",
        alpha
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_portfolio_summary
      WHERE source = ${source} AND report_id = ${reportId}
      ORDER BY member_id ASC`
        );
        return res.rows;
      } catch {
        return [];
      }
    }
  );
  return rows.map((row) => ({ ...row }));
}

export async function getPortfolioTimelineFromMv(
  source: MvNavSource
): Promise<PortfolioSummaryMvRow[]> {
  try {
    const res = await db.execute<PortfolioSummaryMvRow>(
      sql`SELECT
        source,
        report_id AS "reportId",
        member_id AS "memberId",
        as_of_date AS "asOfDate",
        active_count AS "activeCount",
        invested_value AS "investedValue",
        current_value AS "currentValue",
        gain,
        abs_return_pct AS "absReturnPct",
        weighted_holding_days AS "weightedHoldingDays",
        derived_cagr AS "derivedCagr",
        portfolio_xirr AS "portfolioXirr",
        benchmark_cagr AS "benchmarkCagr",
        benchmark_xirr AS "benchmarkXirr",
        alpha
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_portfolio_summary
      WHERE source = ${source} AND member_id = 0
      ORDER BY report_id ASC`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getAllocationBreakdownFromMv(
  source: MvNavSource,
  reportId: number
): Promise<AllocationBreakdownMvRow[]> {
  try {
    const res = await db.execute<AllocationBreakdownMvRow>(
      sql`SELECT
        source,
        report_id AS "reportId",
        dimension,
        bucket_name AS "bucketName",
        holding_count AS "holdingCount",
        invested_value AS "investedValue",
        current_value AS "currentValue",
        gain,
        abs_return_pct AS "absReturnPct",
        weight_pct AS "weightPct"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_allocation_breakdown
      WHERE source = ${source} AND report_id = ${reportId}
      ORDER BY current_value DESC`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getPortfolioRiskMetricsFromMv(
  source: MvNavSource,
  reportId: number
): Promise<Map<string, PortfolioRiskMetricsMvRow>> {
  const map = new Map<string, PortfolioRiskMetricsMvRow>();
  try {
    const res = await db.execute<PortfolioRiskMetricsMvRow>(
      sql`SELECT
        source,
        report_id AS "reportId",
        segment,
        instrument_count AS "instrumentCount",
        total_value AS "totalValue",
        mean,
        std_dev AS "stdDev",
        beta,
        alpha,
        sharpe,
        sortino,
        weighted_cagr AS "weightedCagr"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_portfolio_risk_metrics
      WHERE source = ${source} AND report_id = ${reportId}`
    );
    for (const row of res.rows) {
      map.set(row.segment, row);
    }
    return map;
  } catch {
    return map;
  }
}

export async function getFyPerformanceFromMv(
  source: MvNavSource
): Promise<FyPerformanceMvRow[]> {
  try {
    const res = await db.execute<FyPerformanceMvRow>(
      sql`SELECT
        source,
        fy_label AS "fyLabel",
        start_date AS "startDate",
        end_date AS "endDate",
        opening_invested AS "openingInvested",
        opening_valuation AS "openingValuation",
        fy_invested AS "fyInvested",
        fy_sold AS "fySold",
        closing_valuation AS "closingValuation",
        net_gain AS "netGain",
        abs_return AS "absReturn",
        fy_xirr AS "fyXirr",
        fy_cagr AS "fyCagr",
        benchmark_cagr AS "benchmarkCagr",
        benchmark_xirr AS "benchmarkXirr"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_fy_performance
      WHERE source = ${source}
      ORDER BY start_date ASC`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getAuditReconciliationFromMv(
  source: MvNavSource,
  reportId: number
): Promise<AuditReconciliationMvRow[]> {
  try {
    const res = await db.execute<AuditReconciliationMvRow>(
      sql`SELECT
        source,
        report_id AS "reportId",
        member_id AS "memberId",
        scheme_id AS "schemeId",
        folio_no AS "folioNo",
        snapshot_units AS "snapshotUnits",
        ledger_units AS "ledgerUnits",
        unit_diff AS "unitDiff",
        status
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_audit_reconciliation
      WHERE source = ${source} AND report_id = ${reportId}`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getRollingSeriesFromMv(
  source: MvNavSource,
  schemeCode: string
): Promise<RollingSeriesMvRow[]> {
  const rows = await sharePendingRead(
    pendingRollingSeries,
    JSON.stringify([source, schemeCode]),
    async () => {
      try {
        const res = await db.execute<RollingSeriesMvRow>(
          sql`SELECT
        source,
        scheme_code AS "schemeCode",
        horizon,
        end_date AS "endDate",
        end_nav AS "endNav",
        start_nav AS "startNav",
        rolling_cagr AS "rollingCagr"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_rolling_series
      WHERE source = ${source} AND scheme_code = ${schemeCode}
      ORDER BY horizon ASC, end_date ASC`
        );
        return res.rows;
      } catch {
        return [];
      }
    }
  );
  return rows.map((row) => ({ ...row }));
}

export async function getTaxHarvestingLotsFromMv(
  source: MvNavSource
): Promise<TaxHarvestingLotMvRow[]> {
  try {
    const res = await db.execute<TaxHarvestingLotMvRow>(
      sql`SELECT
        source,
        tx_id AS "txId",
        member_id AS "memberId",
        member_name AS "memberName",
        scheme_id AS "schemeId",
        scheme_name AS "schemeName",
        scheme_code AS "schemeCode",
        category,
        folio_no AS "folioNo",
        tx_date AS "txDate",
        holding_days AS "holdingDays",
        original_units AS "originalUnits",
        remaining_units AS "remainingUnits",
        buy_nav AS "buyNav",
        current_nav AS "currentNav",
        cost_value AS "costValue",
        current_value AS "currentValue",
        unrealized_gain AS "unrealizedGain",
        tax_type AS "taxType"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_tax_harvesting_lots
      WHERE source = ${source}
      ORDER BY tx_date ASC, tx_id ASC`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getNiftyTrajectoryFromMv(
  source: MvNavSource
): Promise<NiftyTrajectoryMvRow[]> {
  try {
    const res = await db.execute<NiftyTrajectoryMvRow>(
      sql`SELECT
        source,
        report_id AS "reportId",
        point_date AS "pointDate",
        invested_value AS "investedValue",
        portfolio_value AS "portfolioValue",
        nifty_nav AS "niftyNav",
        portfolio_return_pct AS "portfolioReturnPct",
        nifty_return_pct AS "niftyReturnPct",
        alpha_spread_pct AS "alphaSpreadPct"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_nifty_trajectory
      WHERE source = ${source}
      ORDER BY point_date ASC`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getAllLatestNavBySourceFromMv(
  source: MvNavSource
): Promise<LatestNavMvRow[]> {
  try {
    const res = await db.execute<LatestNavMvRow>(
      sql`SELECT
        source,
        scheme_code AS "schemeCode",
        latest_nav AS "latestNav",
        latest_date AS "latestDate",
        prev_nav AS "prevNav",
        prev_date AS "prevDate",
        one_day_change_pct AS "oneDayChangePct",
        first_nav AS "firstNav",
        first_nav_date AS "firstNavDate",
        total_points AS "totalPoints"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_latest_nav
      WHERE source = ${source}`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getAllTrailingReturnsBySourceFromMv(
  source: MvNavSource
): Promise<TrailingReturnsMvRow[]> {
  try {
    const res = await db.execute<TrailingReturnsMvRow>(
      sql`SELECT
        source,
        scheme_code AS "schemeCode",
        latest_nav AS "latestNav",
        latest_date AS "latestDate",
        return_1m AS "return1m",
        return_3m AS "return3m",
        return_6m AS "return6m",
        return_1y AS "return1y",
        cagr_3y AS "cagr3y",
        cagr_5y AS "cagr5y",
        cagr_si AS "cagrSi"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_trailing_returns
      WHERE source = ${source}`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getRollingSummaryFromMv(
  source: MvNavSource,
  schemeCode: string
): Promise<RollingSummaryMvRow[]> {
  const rows = await sharePendingRead(
    pendingRollingSummary,
    JSON.stringify([source, schemeCode]),
    async () => {
      try {
        const res = await db.execute<RollingSummaryMvRow>(
          sql`SELECT
        source,
        scheme_code AS "schemeCode",
        horizon,
        total_observations AS "totalObservations",
        avg_return AS "avgReturn",
        median_return AS "medianReturn",
        min_return AS "minReturn",
        max_return AS "maxReturn",
        positive_pct AS "positivePct",
        above_12_pct AS "above12Pct",
        above_15_pct AS "above15Pct"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_rolling_summary
      WHERE source = ${source} AND scheme_code = ${schemeCode}`
        );
        return res.rows;
      } catch {
        return [];
      }
    }
  );
  return rows.map((row) => ({ ...row }));
}

export async function getLookThroughHoldingsFromMv(): Promise<
  LookThroughHoldingMvRow[]
> {
  try {
    const res = await db.execute<LookThroughHoldingMvRow>(
      sql`SELECT
        source,
        scheme_code AS "schemeCode",
        scheme_name AS "schemeName",
        category,
        scheme_value AS "schemeValue",
        stock_key AS "stockKey",
        stock_name AS "stockName",
        sector,
        isin,
        weight_pct AS "weightPct",
        exposure_value AS "exposureValue",
        as_of_date AS "asOfDate"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_look_through_holdings`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getSchemeDailyReturnsFromMv(
  schemeCodes?: string[]
): Promise<SchemeDailyReturnMvRow[]> {
  try {
    if (schemeCodes && schemeCodes.length === 0) return [];
    const filterSql = schemeCodes
      ? sql`WHERE scheme_code IN (${sql.join(
          schemeCodes.map((c) => sql`${c}`),
          sql`, `
        )})`
      : sql``;
    const res = await db.execute<SchemeDailyReturnMvRow>(
      sql`SELECT
        scheme_code AS "schemeCode",
        nav_date AS "navDate",
        nav,
        daily_return AS "dailyReturn",
        running_peak_nav AS "runningPeakNav",
        drawdown_pct AS "drawdownPct"
      FROM ${sql.identifier(DB_SCHEMA)}.mv_all_scheme_daily_returns
      ${filterSql}
      ORDER BY nav_date ASC`
    );
    return res.rows;
  } catch {
    return [];
  }
}
