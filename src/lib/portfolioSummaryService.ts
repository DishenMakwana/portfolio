import { cache } from "react";
import {
  getReportHoldings,
  getReports,
  getRawTransactionsWithMeta,
  getFamilyMembers,
} from "@/lib/portfolioService";
import { buildPortfolioSummaryData } from "@/helpers/portfolioSummary";
import { getGlobalCache } from "@/lib/cacheRegistry";
import type { PortfolioSummaryData } from "@/types/summary";
import type { HoldingDetails } from "@/types/portfolio";
import type { ReportRef } from "@/types/upload-tracker";

// Cache for Portfolio Summary Data
const portfolioSummaryCache = getGlobalCache<string, PortfolioSummaryData>(
  "portfolio:summaryData"
);
const inFlightPortfolioSummaryData = getGlobalCache<
  string,
  Promise<PortfolioSummaryData>
>("portfolio:inFlightSummaryData");

export function clearPortfolioSummaryCache(): void {
  portfolioSummaryCache.clear();
  inFlightPortfolioSummaryData.clear();
}

/**
 * Fetch full Portfolio Summary ledger data including:
 * - Active holdings
 * - Sold/redeemed schemes
 * - Deceased members
 * - 10-column financial figures + XIRR
 */
export const getPortfolioSummaryData = cache(
  async function getPortfolioSummaryData(
    reportId?: number,
    preloadedReportsList?: ReportRef[]
  ): Promise<PortfolioSummaryData> {
    const cacheKey = `summary_${reportId || "latest"}`;
    const cached = portfolioSummaryCache.get(cacheKey);
    if (cached) return cached;

    const inFlight = inFlightPortfolioSummaryData.get(cacheKey);
    if (inFlight) return inFlight;

    const computePromise = (async (): Promise<PortfolioSummaryData> => {
      const reportsListPromise = preloadedReportsList
        ? Promise.resolve(preloadedReportsList)
        : getReports();
      const rawTxsPromise = getRawTransactionsWithMeta();
      const allMembersPromise = getFamilyMembers();
      const holdingsPromise: Promise<HoldingDetails[]> = reportId
        ? getReportHoldings(reportId)
        : reportsListPromise.then((list) =>
            list[0]?.id ? getReportHoldings(list[0].id) : Promise.resolve([])
          );

      const [reportsList, rawTxs, allMembers, holdings] = await Promise.all([
        reportsListPromise,
        rawTxsPromise,
        allMembersPromise,
        holdingsPromise,
      ]);

      const targetReport = reportId
        ? reportsList.find((r) => r.id === reportId) || reportsList[0]
        : reportsList[0];

      if (!targetReport) {
        const emptyResult: PortfolioSummaryData = {
          members: [],
          summary: {
            totalPurchase: 0,
            totalSwitchIn: 0,
            totalRedemption: 0,
            totalSwitchOut: 0,
            totalCurrentValue: 0,
            totalRealizedGain: 0,
            totalUnrealizedGain: 0,
            totalGain: 0,
            xirrPct: 0,
            absReturnPct: 0,
            memberCount: 0,
            schemeCount: 0,
            folioCount: 0,
          },
          asOfDate: "",
          reportId: 0,
          reportsList: [],
        };
        return emptyResult;
      }

      const dbTxs = rawTxs.filter((t) => t.schemeId !== null);

      // Use current date for dynamic holding days calculation on the latest report
      const isLatest =
        !reportId || (reportsList[0] && reportsList[0].id === targetReport.id);
      const effectiveAsOfDate = isLatest
        ? new Date().toISOString().slice(0, 10)
        : targetReport.asOfDate;

      const summaryData = buildPortfolioSummaryData(
        holdings,
        dbTxs,
        allMembers,
        effectiveAsOfDate,
        targetReport.id,
        reportsList
      );

      portfolioSummaryCache.set(cacheKey, summaryData);
      return summaryData;
    })();

    inFlightPortfolioSummaryData.set(cacheKey, computePromise);
    try {
      return await computePromise;
    } finally {
      inFlightPortfolioSummaryData.delete(cacheKey);
    }
  }
);
