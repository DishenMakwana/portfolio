"use server";

import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { revalidatePath } from "next/cache";
import { parseDateToMidnightMs } from "@/utils/dates";
import { parsePortfolioExcel } from "@/lib/parser";
import {
  saveReportSnapshot,
  getReports,
  getReportHoldings,
  getBatchReportTimelineHoldings,
  getSchemes,
  getFamilyMembers,
  updateSchemeCode,
  saveSipMandates,
  clearSipMandates,
  deleteReport,
  clearValuationCache,
  clearPortfolioServiceCaches,
} from "@/lib/portfolioService";
import {
  calculateAlpha,
  getBenchmarkCodeForCategory,
  getBenchmarkHistory,
  clearAllAlphaCaches,
} from "@/lib/alpha";
import {
  isBuyTransactionType,
  isSellTransactionType,
} from "@/helpers/transactions";
import {
  calculateAthCorrectionData,
  getNiftyAthAndCurrentPoints,
  clearAthCache,
} from "@/helpers/ath";
import {
  getHoldingsMetricsFromMv,
  getPortfolioSummaryFromMv,
  getPortfolioTimelineFromMv,
  getAllocationBreakdownFromMv,
} from "@/helpers/mvMetrics";
import { enqueueMvRefresh, scheduleMvRefresh } from "@/lib/mvRefreshManager";
import type {
  PortfolioTransaction,
  AutoMapResult,
  DashboardData,
  RawTransaction,
  ActionResult,
  ReportSummary,
} from "@/types/portfolio";
import type { TransactionType } from "@/types/transactions";
import { clearAllZerodhaCaches, getZerodhaReports } from "@/lib/zerodhaService";
import type { MfDetailsResponse, MfSearchResult } from "@/types/mf-api";
import { clearAllMsflCaches } from "@/lib/msflService";
import { searchMutualFund, autoMapScheme, clearMfApiCache } from "@/lib/mfApi";
import { parseSipExcel } from "@/lib/sipParser";
import { getNifty50IndexHistory, clearNiftyIndexCache } from "@/lib/stockApi";
import { getAmcName } from "@/helpers/allocation";
import {
  getFyTrackerData,
  clearInsightsServiceCaches,
} from "@/lib/insightsService";
import {
  clearAuditDataCache,
  clearAuditMismatchCache,
} from "@/lib/auditService";
import { clearPortfolioSummaryCache } from "@/lib/portfolioSummaryService";
import { clearNiftyAnalysisCache } from "@/lib/niftyAnalysisService";
import { clearSchemeCategoryRankingsCache } from "@/lib/fundRankingService";
import { clearWatchlistCache } from "@/lib/watchlistService";
import { clearIpoCache } from "@/lib/ipoService";
import { clearJourneyCache } from "@/lib/journeyService";
import { getUnlistedStocksSet } from "@/lib/unlistedService";
import { getLastTradingDays, isIndianMarketOpen } from "@/helpers/tradingDays";
import { MARKET_HOURS_CACHE_TTL_MS } from "@/data/api";
import type {
  NotificationSummary,
  MissingUploadNotification,
} from "@/types/notifications";
import { db } from "@/db/db";
import {
  transactions as txTable,
  reports,
  memberReportCagrs,
} from "@/db/schema";

import { eq, lte, inArray, desc } from "drizzle-orm";

import { getGlobalCache, clearAllGlobalCaches } from "@/lib/cacheRegistry";

const execFileAsync = promisify(execFile);

const dashboardDataCache = getGlobalCache<
  string,
  { data: DashboardData; timestamp: number }
>("portfolio:dashboardData");

const inFlightDashboardData = getGlobalCache<string, Promise<DashboardData>>(
  "portfolio:inFlightDashboardData"
);

let notificationsCache: {
  data: ActionResult<NotificationSummary>;
  timestamp: number;
} | null = null;

function clearDashboardDataCache(): void {
  dashboardDataCache.clear();
  inFlightDashboardData.clear();
  notificationsCache = null;
}

/**
 * Universal cache cleaner: clears all in-memory and computational caches
 * across Mutual Funds, Zerodha, MSFL, Transactions, SIPs, Alpha, Ath, and Audit,
 * and purges Next.js full layout and route caches.
 */
export async function purgeAllApplicationCaches(
  skipMvRefresh: boolean = false
): Promise<void> {
  clearAllGlobalCaches();
  clearDashboardDataCache();
  clearInsightsServiceCaches();
  clearAuditDataCache();
  clearPortfolioSummaryCache();
  clearValuationCache();
  clearPortfolioServiceCaches();
  clearSchemeCategoryRankingsCache();
  clearNiftyAnalysisCache();
  clearAthCache();
  clearNiftyIndexCache();
  clearAllAlphaCaches();
  if (!skipMvRefresh) {
    scheduleMvRefresh();
  }
  clearAllZerodhaCaches();
  clearAllMsflCaches();
  clearWatchlistCache();
  clearMfApiCache();
  clearIpoCache();
  clearJourneyCache();
  clearAuditMismatchCache();
  void getUnlistedStocksSet().catch(() => {});

  try {
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/holdings");
    revalidatePath("/valuation");
    revalidatePath("/summary");
    revalidatePath("/nifty-analysis");
    revalidatePath("/family");
    revalidatePath("/insights");
    revalidatePath("/allocation");
    revalidatePath("/watchlist");
    revalidatePath("/sips");
    revalidatePath("/transactions");
    revalidatePath("/fy-tracker");
    revalidatePath("/uploads");
    revalidatePath("/audit");
    revalidatePath("/bullion");
    revalidatePath("/future-projection");
    revalidatePath("/zerodha");
    revalidatePath("/msfl");
    revalidatePath("/mapping");
    revalidatePath("/ipos");
    revalidatePath("/fund/[id]", "page");
    revalidatePath("/watchlist/[id]", "page");
  } catch {
    // Gracefully ignore when executed outside Next.js request context (e.g. CLI benchmarks/scripts)
  }
}

/**
 * Upload and parse Excel report
 */
export async function uploadReportAction(
  formData: FormData
): Promise<ActionResult<{ reportId?: number }>> {
  try {
    const file = formData.get("file") as File;
    if (!file) {
      return { success: false, error: "No file uploaded" };
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = parsePortfolioExcel(buffer);

    if (parsed.holdings.length === 0) {
      return {
        success: false,
        error:
          "No valid holdings found. Please ensure the uploaded sheet is a valid Mutual Fund Valuation report containing the '1. Mutual Fund' tab.",
      };
    }

    // Check if snapshot with this date already exists to prevent duplicate uploads
    const existing = await db.query.reports.findFirst({
      columns: { id: true },
      where: eq(reports.asOfDate, parsed.asOfDate),
    });

    if (existing) {
      const formattedDate = new Date(parsed.asOfDate).toLocaleDateString(
        "en-IN",
        {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }
      );
      return {
        success: false,
        error: `Snapshot for ${formattedDate} already exists. Delete the existing snapshot first if you want to replace it.`,
      };
    }

    const reportId = await saveReportSnapshot(
      parsed.asOfDate,
      file.name,
      parsed.holdings,
      parsed.familyCagr,
      parsed.memberCagrs
    );

    await purgeAllApplicationCaches(true);
    enqueueMvRefresh("mf_holdings_upload", "mf_report_upload", () =>
      purgeAllApplicationCaches(true)
    );

    return { success: true, data: { reportId } };
  } catch (error: unknown) {
    console.error("Upload Action Error:", error);
    const errorMsg =
      error instanceof Error ? error.message : "Failed to parse file";
    return { success: false, error: errorMsg };
  }
}

/**
 * Delete a report snapshot
 */
export async function deleteReportAction(
  reportId: number
): Promise<ActionResult> {
  try {
    await deleteReport(reportId);
    await purgeAllApplicationCaches(true);
    enqueueMvRefresh("mf_holdings_upload", "mf_report_upload", () =>
      purgeAllApplicationCaches(true)
    );
    return { success: true };
  } catch (error: unknown) {
    console.error("Delete Action Error:", error);
    const errorMsg =
      error instanceof Error ? error.message : "Failed to delete report";
    return {
      success: false,
      error: errorMsg,
    };
  }
}

/**
 * Search public mutual funds API
 */
export async function searchMfApiAction(
  query: string,
  signal?: AbortSignal
): Promise<ActionResult<MfSearchResult[]>> {
  return await searchMutualFund(query, signal);
}

/**
 * Update scheme API code mapping
 */
export async function updateSchemeMappingAction(
  schemeId: number,
  code: string | null
): Promise<{ success: boolean; error?: string }> {
  try {
    await updateSchemeCode(schemeId, code);
    await purgeAllApplicationCaches(true);
    enqueueMvRefresh("mf_holdings_upload", "mf_report_upload", () =>
      purgeAllApplicationCaches(true)
    );
    return { success: true };
  } catch (error: unknown) {
    const errorMsg =
      error instanceof Error ? error.message : "Failed to update mapping";
    return { success: false, error: errorMsg };
  }
}

/**
 * Auto-fetch and map ALL schemes using fuzzy name matching against api.mfapi.in
 * Returns a detailed per-scheme result including confidence scores and top matches.
 */
export async function autoMapAllSchemesAction(
  onlyUnmapped: boolean = true
): Promise<{ results: AutoMapResult[]; savedCount: number }> {
  const allSchemes = await getSchemes();

  const targets = onlyUnmapped
    ? allSchemes.filter((s) => !s.schemeCodeApi)
    : allSchemes;
  const alreadyMapped = onlyUnmapped
    ? allSchemes.filter((s) => s.schemeCodeApi)
    : [];

  const results: AutoMapResult[] = [];
  let savedCount = 0;

  for (const scheme of alreadyMapped) {
    results.push({
      schemeId: scheme.id,
      schemeName: scheme.name,
      status: "already_mapped",
      schemeCode: scheme.schemeCodeApi,
      confidence: null,
      topMatches: [],
    });
  }

  const CHUNK_SIZE = 5;
  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const chunk = targets.slice(i, i + CHUNK_SIZE);
    const chunkResults = await Promise.all(
      chunk.map(async (scheme): Promise<AutoMapResult> => {
        try {
          // Build a clean search query from the scheme name
          const cleanName = scheme.name
            .replace(/Reg(?:ular)?/gi, "")
            .replace(/\(G\)/g, "Growth")
            .replace(/Growth/gi, "")
            .replace(/-+/g, " ")
            .replace(/\s+/g, " ")
            .trim();

          const searchQuery = cleanName.slice(0, 35);
          const searchRes = await searchMutualFund(searchQuery);
          const searchResults = searchRes.data || [];

          if (!searchRes.success || searchResults.length === 0) {
            return {
              schemeId: scheme.id,
              schemeName: scheme.name,
              status: "not_found",
              schemeCode: null,
              confidence: null,
              topMatches: [],
            };
          }

          const mapped = await autoMapScheme(scheme.name);

          const topMatches = searchResults.slice(0, 5).map((r) => ({
            schemeCode: r.schemeCode,
            schemeName: r.schemeName,
          }));

          if (!mapped) {
            return {
              schemeId: scheme.id,
              schemeName: scheme.name,
              status: "not_found",
              schemeCode: null,
              confidence: null,
              topMatches,
            };
          }

          const confidencePct = Math.round(mapped.confidence * 100);
          // Auto-save if confidence is high enough (>=55%)
          if (confidencePct >= 55) {
            await updateSchemeCode(scheme.id, mapped.schemeCode);
            savedCount++;
            return {
              schemeId: scheme.id,
              schemeName: scheme.name,
              status: "mapped",
              schemeCode: mapped.schemeCode,
              confidence: confidencePct,
              topMatches,
            };
          } else {
            // Low confidence — surface matches to user but don't save
            return {
              schemeId: scheme.id,
              schemeName: scheme.name,
              status: "low_confidence",
              schemeCode: mapped.schemeCode,
              confidence: confidencePct,
              topMatches,
            };
          }
        } catch {
          return {
            schemeId: scheme.id,
            schemeName: scheme.name,
            status: "api_error",
            schemeCode: null,
            confidence: null,
            topMatches: [],
          };
        }
      })
    );
    results.push(...chunkResults);
  }

  if (savedCount > 0) {
    await purgeAllApplicationCaches(true);
    enqueueMvRefresh("mf_holdings_upload", "mf_report_upload", () =>
      purgeAllApplicationCaches(true)
    );
  }

  return { results, savedCount };
}

/**
 * Fetch and calculate all dashboard metrics
 */
export async function getDashboardDataAction(
  reportId?: number,
  preloadedReports?: ReportSummary[]
): Promise<DashboardData> {
  const reportsList = preloadedReports || (await getReports());
  if (reportsList.length === 0) {
    return {
      reportsList: [],
      selectedReport: null,
      totals: {
        invested: 0,
        currentValue: 0,
        gain: 0,
        absoluteReturn: 0,
        portfolioXirr: 0,
        benchmarkXirr: 0,
        alpha: 0,
        cagr: 0,
        benchmarkCagr: 0,
      },
      memberSummaries: [],
      holdings: [],
      categoryAllocation: [],
      capAllocation: [],
      amcAllocation: [],
      metricDeltas: {
        previousDate: null,
        portfolioXirr: null,
        benchmarkXirr: null,
        alpha: null,
        cagr: null,
        currentValueDiff: null,
        investedDiff: null,
      },
      timelineData: [],
    };
  }

  // Sort reports oldest to newest for previous-snapshot comparisons and timeline charts.
  const chronologicalReports = [...reportsList].sort(
    (a, b) => new Date(a.asOfDate).getTime() - new Date(b.asOfDate).getTime()
  );

  // Find selected report or use latest
  const selectedReport = reportId
    ? reportsList.find((r) => r.id === reportId) || reportsList[0]
    : reportsList[0];

  const marketOpen = isIndianMarketOpen();
  const cacheKey = `dashboard:${selectedReport.id}:${selectedReport.asOfDate}:${reportsList.length}`;
  const cached = dashboardDataCache.get(cacheKey);
  const cacheTtl = marketOpen ? MARKET_HOURS_CACHE_TTL_MS : 24 * 60 * 60 * 1000;
  if (cached && Date.now() - cached.timestamp < cacheTtl) {
    return cached.data;
  }

  const existingInFlight = inFlightDashboardData.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const computePromise = computeDashboardData(
    chronologicalReports,
    selectedReport,
    reportsList,
    cacheKey,
    reportId
  );

  inFlightDashboardData.set(cacheKey, computePromise);
  return computePromise;
}

function extractPortfolioTransactions(
  txHistory: (RawTransaction & {
    memberId?: number | null;
    schemeId?: number | null;
    transactionType?: string | null;
  })[],
  filterFn?: (
    tx: RawTransaction & {
      memberId?: number | null;
      schemeId?: number | null;
      transactionType?: string | null;
    }
  ) => boolean
): PortfolioTransaction[] {
  return txHistory.filter(filterFn || (() => true)).map((tx) => ({
    date: tx.date,
    type: (tx.type || "BUY") as TransactionType,
    transactionType: tx.transactionType || tx.type || undefined,
    amount: tx.amount,
    units: tx.units,
    memberId: tx.memberId ?? undefined,
    schemeId: tx.schemeId ?? undefined,
  }));
}

async function computeDashboardData(
  chronologicalReports: ReportSummary[],
  selectedReport: ReportSummary,
  reportsList: ReportSummary[],
  cacheKey: string,
  requestedReportId?: number
): Promise<DashboardData> {
  try {
    const selectedReportIndex = chronologicalReports.findIndex(
      (r) => r.id === selectedReport.id
    );
    const previousReport =
      selectedReportIndex > 0
        ? chronologicalReports[selectedReportIndex - 1]
        : null;

    const latestTimelineDate =
      chronologicalReports[chronologicalReports.length - 1]?.asOfDate ||
      selectedReport.asOfDate;

    // Pre-fetch all member CAGRs for selected and previous reports to avoid N+1 queries in loop
    const reportIdsToCheck = [selectedReport.id];
    if (previousReport) {
      reportIdsToCheck.push(previousReport.id);
    }

    // Run DB queries and external API calls in parallel for optimal render performance
    const [
      holdings,
      allMemberCagrs,
      allTimelineTxs,
      previousHoldings,
      dbMembers,
      allDBSchemes,
      niftyIndexDetails,
      timelineHoldingsBatchMap,
      defaultBenchmarkHistory,
    ] = await Promise.all([
      getReportHoldings(selectedReport.id, selectedReport.asOfDate),
      db
        .select({
          reportId: memberReportCagrs.reportId,
          memberId: memberReportCagrs.memberId,
          cagr: memberReportCagrs.cagr,
        })
        .from(memberReportCagrs)
        .where(inArray(memberReportCagrs.reportId, reportIdsToCheck)),
      db
        .select({
          id: txTable.id,
          memberId: txTable.memberId,
          schemeId: txTable.schemeId,
          folioNo: txTable.folioNo,
          date: txTable.date,
          type: txTable.type,
          transactionType: txTable.transactionType,
          units: txTable.units,
          nav: txTable.nav,
          amount: txTable.amount,
          sourceReportId: txTable.sourceReportId,
        })
        .from(txTable)
        .where(lte(txTable.date, latestTimelineDate))
        .orderBy(desc(txTable.date), desc(txTable.id)),
      previousReport
        ? getReportHoldings(previousReport.id, previousReport.asOfDate)
        : Promise.resolve([]),
      getFamilyMembers(),
      getSchemes(),
      getNifty50IndexHistory("5y"),
      getBatchReportTimelineHoldings(chronologicalReports.map((r) => r.id)),
      getBenchmarkHistory("120716"),
    ]);

    const txHistory = allTimelineTxs.filter(
      (tx) => tx.date <= selectedReport.asOfDate
    );

    const memberCagrMap = new Map<string, number>();
    allMemberCagrs.forEach((c) => {
      memberCagrMap.set(`${c.reportId}_${c.memberId}`, c.cagr);
    });

    // Calculate Active Holdings for portfolio-wide totals
    const activeHoldings = holdings.filter(
      (h) => (h.balanceUnits ?? 0) > 0.0001 || (h.currentValue ?? 0) > 0
    );
    const activePreviousHoldings = previousHoldings.filter(
      (h) => (h.balanceUnits ?? 0) > 0.0001 || (h.currentValue ?? 0) > 0
    );

    // Calculate Overall Portfolio Metrics
    // XIRR methodology: Include SWITCH IN/OUT (real value transfers between funds),
    // exclude only STP (Systematic Transfer In/Out — these are pure internal rollovers that roughly cancel each other)
    const overallTxs = extractPortfolioTransactions(txHistory, (tx) => {
      const tType = (tx.transactionType || tx.type || "").toUpperCase().trim();
      // Exclude Systematic Transfers (STP) — they are internal rollovers
      if (tType.startsWith("SYSTEMATIC TRANSFER") || tType.startsWith("STP"))
        return false;
      return isBuyTransactionType(tType) || isSellTransactionType(tType);
    });
    const overallValuation = activeHoldings.reduce(
      (acc, h) => acc + h.currentValue,
      0
    );
    const overallInvested = activeHoldings.reduce(
      (acc, h) => acc + h.purchaseValue,
      0
    );

    const previousValuation = activePreviousHoldings.reduce(
      (acc, h) => acc + h.currentValue,
      0
    );
    const previousInvested = activePreviousHoldings.reduce(
      (acc, h) => acc + h.purchaseValue,
      0
    );
    const previousTxs = previousReport
      ? extractPortfolioTransactions(
          txHistory,
          (tx) => tx.date <= previousReport.asOfDate
        )
      : [];

    // Pre-resolve benchmark codes and pre-fetch distinct benchmark histories concurrently
    const holdingBenchmarkCodeMap = new Map<number, string>();
    const benchmarkHistoryPromises = new Map<
      string,
      Promise<MfDetailsResponse | null>
    >();
    benchmarkHistoryPromises.set(
      "120716",
      Promise.resolve(defaultBenchmarkHistory)
    );

    // Kick off all MV queries concurrently alongside benchmark code resolution
    const mvBatchPromise = Promise.all([
      getHoldingsMetricsFromMv("mf", selectedReport.id),
      getPortfolioSummaryFromMv("mf", selectedReport.id),
      previousReport
        ? getPortfolioSummaryFromMv("mf", previousReport.id)
        : Promise.resolve([]),
      getAllocationBreakdownFromMv("mf", selectedReport.id),
      getPortfolioTimelineFromMv("mf"),
    ]);

    await Promise.all(
      holdings.map(async (h) => {
        const code = await getBenchmarkCodeForCategory(
          h.category,
          h.schemeName
        );
        const resolvedCode = code || "120716";
        holdingBenchmarkCodeMap.set(h.id, resolvedCode);
        if (!benchmarkHistoryPromises.has(resolvedCode)) {
          benchmarkHistoryPromises.set(
            resolvedCode,
            getBenchmarkHistory(resolvedCode)
          );
        }
      })
    );

    const benchmarkHistoriesMap = new Map<string, MfDetailsResponse | null>();
    const [
      [
        mvHoldingsMap,
        mvSummaryRows,
        mvPrevSummaryRows,
        mvAllocationRows,
        mvTimelineRows,
      ],
    ] = await Promise.all([
      mvBatchPromise,
      Promise.all(
        Array.from(benchmarkHistoryPromises.entries()).map(
          async ([code, promise]) => {
            benchmarkHistoriesMap.set(code, await promise);
          }
        )
      ),
    ]);

    // 1. Calculate Scheme level XIRR in parallel
    const detailedHoldings = await Promise.all(
      holdings.map(async (h) => {
        const mvRow = mvHoldingsMap.get(`hs:${h.id}`);
        if (mvRow) {
          return {
            ...h,
            cagr: mvRow.annualisedCagr,
            xirr: mvRow.portfolioXirr,
            alpha: mvRow.alpha,
            benchmarkXirr: mvRow.benchmarkXirr,
            benchmarkCagr: mvRow.benchmarkCagr,
          };
        }
        let schemeTxs = extractPortfolioTransactions(
          txHistory,
          (tx) =>
            tx.schemeId === h.schemeId &&
            tx.memberId === h.memberId &&
            (!!h.folioNo && !!tx.folioNo
              ? tx.folioNo === h.folioNo || h.folioNo.includes(tx.folioNo)
              : true)
        );

        if (schemeTxs.length === 0) {
          schemeTxs = extractPortfolioTransactions(
            txHistory,
            (tx) => tx.schemeId === h.schemeId && tx.memberId === h.memberId
          );
        }

        let hCagr = h.cagr || 0;
        if (h.holdingDays && h.holdingDays > 0) {
          if (h.holdingDays < 30) {
            hCagr = h.absoluteReturn;
          } else if (h.holdingDays <= 365) {
            hCagr = (h.absoluteReturn * 365) / h.holdingDays;
          }
        }

        let schemeXirr = hCagr;
        let schemeAlpha = 0;
        let benchmarkXirr: number | null = null;
        let benchmarkCagr: number | null = null;

        if (schemeTxs.length >= 1) {
          const benchmarkCode = holdingBenchmarkCodeMap.get(h.id) || "120716";
          const preloadedBench =
            benchmarkHistoriesMap.get(benchmarkCode) ?? undefined;
          const metrics = await calculateAlpha(
            schemeTxs,
            selectedReport.asOfDate,
            h.currentValue,
            benchmarkCode,
            preloadedBench
          );
          if (metrics.portfolioXirr !== 0 && !isNaN(metrics.portfolioXirr)) {
            schemeXirr =
              h.holdingDays && h.holdingDays < 30
                ? h.absoluteReturn
                : metrics.portfolioXirr;
            schemeAlpha = metrics.alpha;
          }
          if (metrics.benchmarkXirr !== 0 && !isNaN(metrics.benchmarkXirr)) {
            benchmarkXirr = metrics.benchmarkXirr;
          }
          if (
            metrics.benchmarkCagrSinceInception !== 0 &&
            !isNaN(metrics.benchmarkCagrSinceInception)
          ) {
            benchmarkCagr = metrics.benchmarkCagrSinceInception;
          }
        }

        return {
          ...h,
          cagr: Math.round(hCagr * 100) / 100,
          xirr: Math.round(schemeXirr * 100) / 100,
          alpha: schemeAlpha,
          benchmarkXirr,
          benchmarkCagr,
        };
      })
    );

    // Use current date for dynamic holding days & XIRR calculations on the latest report
    const isLatest =
      !requestedReportId ||
      (chronologicalReports.length > 0 &&
        chronologicalReports[chronologicalReports.length - 1].id ===
          selectedReport.id);
    const effectiveAsOfDate = isLatest
      ? new Date().toISOString().slice(0, 10)
      : selectedReport.asOfDate;

    // Point-to-Point Holding Period CAGR (matches Excel formula)
    let derivedCagr = 0;
    if (overallInvested > 0 && overallValuation > 0) {
      const weightedHoldingDaysNum = activeHoldings.reduce(
        (acc, h) => acc + (h.holdingDays || 0) * (h.purchaseValue || 0),
        0
      );
      const weightedHoldingDays = Math.round(
        weightedHoldingDaysNum / overallInvested
      );
      const absReturnPct =
        ((overallValuation - overallInvested) / overallInvested) * 100;
      if (weightedHoldingDays > 0) {
        if (weightedHoldingDays < 30) {
          derivedCagr = absReturnPct;
        } else if (weightedHoldingDays <= 365) {
          derivedCagr = (absReturnPct * 365) / weightedHoldingDays;
        } else {
          derivedCagr =
            (Math.pow(
              overallValuation / overallInvested,
              365 / weightedHoldingDays
            ) -
              1) *
            100;
        }
      }
    }

    const currentCagr = derivedCagr;

    const mvOverallSummary = mvSummaryRows.find((r) => r.memberId === 0);
    const mvPrevOverallSummary = mvPrevSummaryRows.find(
      (r) => r.memberId === 0
    );
    if (mvAllocationRows.length === 0) {
      // Fallback to in-memory allocation aggregation below
    }

    // Run overall alpha, previous report member metrics, current member metrics,
    // and timeline alpha calculations concurrently in a unified Promise.all batch.
    const alphaMetricsPromise = Promise.all([
      mvOverallSummary && !isLatest
        ? Promise.resolve({
            portfolioXirr: mvOverallSummary.portfolioXirr,
            benchmarkXirr: mvOverallSummary.benchmarkXirr,
            benchmarkCagrSinceInception: mvOverallSummary.benchmarkXirr,
            alpha: mvOverallSummary.alpha,
          })
        : calculateAlpha(
            overallTxs,
            effectiveAsOfDate,
            overallValuation,
            "120716",
            defaultBenchmarkHistory
          ),
      previousReport
        ? mvPrevOverallSummary
          ? Promise.resolve({
              portfolioXirr: mvPrevOverallSummary.portfolioXirr,
              benchmarkXirr: mvPrevOverallSummary.benchmarkXirr,
              benchmarkCagrSinceInception: mvPrevOverallSummary.benchmarkXirr,
              alpha: mvPrevOverallSummary.alpha,
            })
          : calculateAlpha(
              previousTxs,
              previousReport.asOfDate,
              previousValuation,
              "120716",
              defaultBenchmarkHistory
            )
        : Promise.resolve({
            portfolioXirr: 0,
            benchmarkXirr: 0,
            alpha: 0,
            benchmarkCagrSinceInception: 0,
          }),
    ]);

    const previousMemberMetricsPromise = (async () => {
      const prevMap = new Map<
        string,
        {
          xirr: number;
          cagr: number;
          alpha: number;
          invested: number;
          currentValue: number;
        }
      >();
      if (!previousReport) return prevMap;

      const previousMembers = Array.from(
        new Set(previousHoldings.map((h) => h.memberName))
      );
      await Promise.all(
        previousMembers.map(async (name) => {
          const allMemberHoldings = previousHoldings.filter(
            (h) => h.memberName === name
          );
          const memberHoldings = allMemberHoldings.filter(
            (h) => (h.balanceUnits ?? 0) > 0.0001 || (h.currentValue ?? 0) > 0
          );
          const invested = memberHoldings.reduce(
            (acc, h) => acc + h.purchaseValue,
            0
          );
          const currentValue = memberHoldings.reduce(
            (acc, h) => acc + h.currentValue,
            0
          );
          const storedMemberCagrVal =
            allMemberHoldings.length > 0
              ? memberCagrMap.get(
                  `${previousReport.id}_${allMemberHoldings[0].memberId}`
                )
              : null;
          const activeMemberHoldings = memberHoldings.filter(
            (h) => (h.balanceUnits ?? 0) > 0.0001 && h.currentValue > 0
          );
          const isMemberActive =
            activeMemberHoldings.length > 0 && currentValue > 0;

          let derivedMemberCagr = 0;
          if (isMemberActive && invested > 0 && currentValue > 0) {
            const mWeightedDaysNum = activeMemberHoldings.reduce(
              (acc, h) => acc + (h.holdingDays || 0) * (h.purchaseValue || 0),
              0
            );
            const mWeightedDays = Math.round(mWeightedDaysNum / invested);
            const mAbsReturnPct = ((currentValue - invested) / invested) * 100;
            if (mWeightedDays > 0) {
              if (mWeightedDays <= 365) {
                derivedMemberCagr = (mAbsReturnPct * 365) / mWeightedDays;
              } else {
                derivedMemberCagr =
                  (Math.pow(currentValue / invested, 365 / mWeightedDays) - 1) *
                  100;
              }
            }
          }

          const cagr = isMemberActive
            ? storedMemberCagrVal !== undefined && storedMemberCagrVal !== null
              ? storedMemberCagrVal
              : derivedMemberCagr
            : 0;

          const memberTxs = extractPortfolioTransactions(txHistory, (tx) => {
            const tType = (tx.transactionType || tx.type || "")
              .toUpperCase()
              .trim();
            if (
              tType.startsWith("SYSTEMATIC TRANSFER") ||
              tType.startsWith("STP")
            )
              return false;
            const dbHolding = memberHoldings.find(
              (h) => h.schemeId === tx.schemeId
            );
            return (
              !!dbHolding &&
              tx.memberId === dbHolding.memberId &&
              tx.date <= previousReport.asOfDate
            );
          });
          let xirr = 0;
          let alpha = 0;
          if (isMemberActive && memberTxs.length >= 1) {
            const metrics = await calculateAlpha(
              memberTxs,
              previousReport.asOfDate,
              currentValue,
              "120716",
              defaultBenchmarkHistory
            );
            xirr = metrics.portfolioXirr;
            alpha = metrics.alpha;
          }

          prevMap.set(name, {
            xirr,
            cagr,
            alpha,
            invested,
            currentValue,
          });
          if (memberHoldings[0]?.memberId) {
            prevMap.set(`id_${memberHoldings[0].memberId}`, {
              xirr,
              cagr,
              alpha,
              invested,
              currentValue,
            });
          }
        })
      );
      return prevMap;
    })();

    const dbMembersMap = new Map<string, (typeof dbMembers)[number]>();
    dbMembers.forEach((m) => {
      dbMembersMap.set(m.name, m);
    });

    const members = Array.from(new Set(holdings.map((h) => h.memberName))).sort(
      (a, b) => a.localeCompare(b)
    );

    const memberBasePromise = Promise.all(
      members.map(async (name) => {
        const allMemberHoldings = holdings.filter((h) => h.memberName === name);
        const memberHoldings = allMemberHoldings.filter(
          (h) => (h.balanceUnits ?? 0) > 0.0001 || (h.currentValue ?? 0) > 0
        );
        const invested = memberHoldings.reduce(
          (acc, h) => acc + h.purchaseValue,
          0
        );
        const currentValue = memberHoldings.reduce(
          (acc, h) => acc + h.currentValue,
          0
        );
        const gain = currentValue - invested;

        const activeMemberHoldings = memberHoldings.filter(
          (h) => (h.balanceUnits ?? 0) > 0.0001 && h.currentValue > 0
        );
        const isMemberActive =
          activeMemberHoldings.length > 0 && currentValue > 0;

        const storedMemberCagrVal =
          allMemberHoldings.length > 0
            ? memberCagrMap.get(
                `${selectedReport.id}_${allMemberHoldings[0].memberId}`
              )
            : null;

        let derivedMemberCagr = 0;
        if (isMemberActive && invested > 0 && currentValue > 0) {
          const mWeightedDaysNum = activeMemberHoldings.reduce(
            (acc, h) => acc + (h.holdingDays || 0) * (h.purchaseValue || 0),
            0
          );
          const mWeightedDays = Math.round(mWeightedDaysNum / invested);
          const mAbsReturnPct = ((currentValue - invested) / invested) * 100;
          if (mWeightedDays > 0) {
            if (mWeightedDays <= 365) {
              derivedMemberCagr = (mAbsReturnPct * 365) / mWeightedDays;
            } else {
              derivedMemberCagr =
                (Math.pow(currentValue / invested, 365 / mWeightedDays) - 1) *
                100;
            }
          }
        }

        const cagr = isMemberActive
          ? storedMemberCagrVal !== undefined && storedMemberCagrVal !== null
            ? storedMemberCagrVal
            : derivedMemberCagr
          : 0;

        let mXirr = 0;
        let mAlpha = 0;

        const pan = allMemberHoldings[0]?.memberPan || null;
        const memberId = allMemberHoldings[0]?.memberId;
        const profile = dbMembersMap.get(name);
        const targetMemberId = memberId || profile?.id;

        const pureMemberTxs = extractPortfolioTransactions(txHistory, (tx) => {
          if (targetMemberId && tx.memberId !== targetMemberId) return false;
          const tType = (tx.transactionType || tx.type || "")
            .toUpperCase()
            .trim();
          if (
            tType.startsWith("SYSTEMATIC TRANSFER") ||
            tType.startsWith("STP")
          )
            return false;
          return isBuyTransactionType(tType) || isSellTransactionType(tType);
        });

        if (pureMemberTxs.length >= 1) {
          const memberMetrics = await calculateAlpha(
            pureMemberTxs,
            selectedReport.asOfDate,
            currentValue,
            "120716",
            defaultBenchmarkHistory
          );
          mXirr = memberMetrics.portfolioXirr;
          mAlpha = memberMetrics.alpha;
        }

        if (mXirr === 0) {
          if (
            storedMemberCagrVal !== undefined &&
            storedMemberCagrVal !== null &&
            storedMemberCagrVal > 0
          ) {
            mXirr = storedMemberCagrVal;
          }
        }

        return {
          name,
          pan,
          memberId,
          invested,
          currentValue,
          gain,
          cagr,
          xirr: mXirr,
          alpha: mAlpha,
          profile,
        };
      })
    );

    // 5. Timeline data (invested vs value over time)
    const mvTimelineMap = new Map(
      mvTimelineRows.map((row) => [row.reportId, row])
    );
    const timelineDataPromise = Promise.all(
      chronologicalReports.map(async (r) => {
        const formattedDate = new Date(r.asOfDate).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });

        const mvPoint = mvTimelineMap.get(r.id);
        if (mvPoint) {
          return {
            date: formattedDate,
            invested: mvPoint.investedValue,
            value: mvPoint.currentValue,
            portfolioXirr: mvPoint.portfolioXirr,
            benchmarkXirr: mvPoint.benchmarkXirr,
            alpha: mvPoint.alpha,
            cagr:
              r.cagr !== undefined && r.cagr !== null
                ? r.cagr
                : mvPoint.derivedCagr,
          };
        }

        const snapHoldings = timelineHoldingsBatchMap.get(r.id) || [];
        const activeSnapHoldings = snapHoldings.filter(
          (h) => (h.balanceUnits ?? 0) > 0.0001 || (h.currentValue ?? 0) > 0
        );
        const snapInvested = activeSnapHoldings.reduce(
          (acc, h) => acc + h.purchaseValue,
          0
        );
        const snapValue = activeSnapHoldings.reduce(
          (acc, h) => acc + h.currentValue,
          0
        );
        let derivedSnapCagr = 0;
        if (snapInvested > 0 && snapValue > 0) {
          const snapWeightedDaysNum = activeSnapHoldings.reduce(
            (acc, h) => acc + (h.holdingDays || 0) * (h.purchaseValue || 0),
            0
          );
          const snapWeightedDays = Math.round(
            snapWeightedDaysNum / snapInvested
          );
          const snapAbsReturnPct =
            ((snapValue - snapInvested) / snapInvested) * 100;
          if (snapWeightedDays > 0) {
            if (snapWeightedDays <= 365) {
              derivedSnapCagr = (snapAbsReturnPct * 365) / snapWeightedDays;
            } else {
              derivedSnapCagr =
                (Math.pow(snapValue / snapInvested, 365 / snapWeightedDays) -
                  1) *
                100;
            }
          }
        }

        const snapCagr =
          r.cagr !== undefined && r.cagr !== null ? r.cagr : derivedSnapCagr;
        const snapTxs: PortfolioTransaction[] = allTimelineTxs
          .filter((tx) => tx.date <= r.asOfDate)
          .map((tx) => ({
            date: tx.date,
            type: tx.type as TransactionType,
            amount: tx.amount,
            units: tx.units,
          }));
        const snapAlpha = await calculateAlpha(
          snapTxs,
          r.asOfDate,
          snapValue,
          "120716",
          defaultBenchmarkHistory
        );

        return {
          date: formattedDate,
          invested: snapInvested,
          value: snapValue,
          portfolioXirr: snapAlpha.portfolioXirr,
          benchmarkXirr: snapAlpha.benchmarkXirr,
          alpha: snapAlpha.alpha,
          cagr: snapCagr,
        };
      })
    );

    // Concurrently resolve all heavy calculations
    const [
      [alphaMetrics, previousAlphaMetrics],
      previousMemberMetrics,
      memberBaseList,
      timelineData,
    ] = await Promise.all([
      alphaMetricsPromise,
      previousMemberMetricsPromise,
      memberBasePromise,
      timelineDataPromise,
    ]);

    const portfolioXirr = alphaMetrics.portfolioXirr;
    const benchmarkXirr = alphaMetrics.benchmarkXirr;
    const benchmarkCagr = alphaMetrics.benchmarkCagrSinceInception;
    const alpha = alphaMetrics.alpha;

    let metricDeltas: DashboardData["metricDeltas"] = {
      previousDate: previousReport?.asOfDate || null,
      portfolioXirr: null,
      benchmarkXirr: null,
      alpha: null,
      cagr: null,
      currentValueDiff: null,
      investedDiff: null,
    };

    if (previousReport) {
      let derivedPrevCagr = 0;
      if (previousInvested > 0 && previousValuation > 0) {
        const prevWeightedHoldingDaysNum = activePreviousHoldings.reduce(
          (acc, h) => acc + (h.holdingDays || 0) * (h.purchaseValue || 0),
          0
        );
        const prevWeightedHoldingDays = Math.round(
          prevWeightedHoldingDaysNum / previousInvested
        );
        const prevAbsReturnPct =
          ((previousValuation - previousInvested) / previousInvested) * 100;
        if (prevWeightedHoldingDays > 0) {
          if (prevWeightedHoldingDays <= 365) {
            derivedPrevCagr =
              (prevAbsReturnPct * 365) / prevWeightedHoldingDays;
          } else {
            derivedPrevCagr =
              (Math.pow(
                previousValuation / previousInvested,
                365 / prevWeightedHoldingDays
              ) -
                1) *
              100;
          }
        }
      }

      const previousCagr =
        previousReport.cagr !== undefined && previousReport.cagr !== null
          ? previousReport.cagr
          : derivedPrevCagr;

      metricDeltas = {
        previousDate: previousReport.asOfDate,
        portfolioXirr: portfolioXirr - previousAlphaMetrics.portfolioXirr,
        benchmarkXirr: benchmarkXirr - previousAlphaMetrics.benchmarkXirr,
        alpha: alpha - previousAlphaMetrics.alpha,
        cagr: currentCagr - previousCagr,
        currentValueDiff: overallValuation - previousValuation,
        investedDiff: overallInvested - previousInvested,
      };
    }

    const memberSummaries = memberBaseList.map((m) => {
      const previousMember =
        (m.memberId ? previousMemberMetrics.get(`id_${m.memberId}`) : null) ||
        previousMemberMetrics.get(m.name);

      return {
        name: m.name,
        pan: m.pan,
        invested: m.invested,
        currentValue: m.currentValue,
        gain: m.gain,
        cagr: m.cagr,
        xirr: m.xirr,
        alpha: m.alpha,
        cagrDelta: previousMember ? m.cagr - previousMember.cagr : null,
        xirrDelta: previousMember ? m.xirr - previousMember.xirr : null,
        alphaDelta: previousMember ? m.alpha - previousMember.alpha : null,
        currentValueDelta: previousMember
          ? m.currentValue - previousMember.currentValue
          : null,
        investedDelta: previousMember
          ? m.invested - previousMember.invested
          : null,
        address: m.profile?.address || null,
        email: m.profile?.email || null,
        mobile: m.profile?.mobile || null,
        dematNominee: m.profile?.dematNominee || null,
        dpId: m.profile?.dpId || null,
        clientId: m.profile?.clientId || null,
        dpName: m.profile?.dpName || null,
        boSubStatus: m.profile?.boSubStatus || null,
        bsda: m.profile?.bsda || null,
        rgess: m.profile?.rgess || null,
        accountStatus: m.profile?.accountStatus || null,
        frozenStatus: m.profile?.frozenStatus || null,
        boStatus: m.profile?.boStatus || null,
        nsdlId: m.profile?.nsdlId || null,
        dob: m.profile?.dob || null,
        aadhaarStatus: m.profile?.aadhaarStatus || null,
        linkedBankName: m.profile?.linkedBankName || null,
        linkedBankIfsc: m.profile?.linkedBankIfsc || null,
        linkedBankAccountNo: m.profile?.linkedBankAccountNo || null,
      };
    });

    // 4. Asset Allocations
    const categoryMap = new Map<string, number>();
    const capMap = new Map<string, number>();
    const amcMap = new Map<string, number>();

    // Use pre-fetched allDBSchemes from initial Promise.all
    const dbCategories = Array.from(
      new Set(allDBSchemes.map((s) => s.category).filter(Boolean))
    );
    const dbAmcs = Array.from(
      new Set(allDBSchemes.map((s) => getAmcName(s.name)).filter(Boolean))
    );

    // Initialize all DB categories & AMCs with 0 so zero-value items are included in breakdown
    dbCategories.forEach((cat) => {
      categoryMap.set(cat, 0);
      capMap.set(cat, 0);
    });
    dbAmcs.forEach((amc) => {
      amcMap.set(amc, 0);
    });

    for (const h of holdings) {
      if ((h.balanceUnits ?? 0) <= 0.0001 && (h.currentValue ?? 0) <= 0)
        continue;

      // Category allocation (directly from schemes.category database column)
      categoryMap.set(
        h.category,
        (categoryMap.get(h.category) || 0) + h.currentValue
      );

      // Scheme Category Allocation (directly from schemes.category database column)
      capMap.set(h.category, (capMap.get(h.category) || 0) + h.currentValue);

      // AMC allocation
      const amcName = getAmcName(h.schemeName);
      amcMap.set(amcName, (amcMap.get(amcName) || 0) + h.currentValue);
    }

    const categoryAllocation = Array.from(categoryMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    const capAllocation = Array.from(capMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    const amcAllocation = Array.from(amcMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

    // 6. All-Time High (ATH) & Correction Calculations
    let maxInvested = {
      value: overallInvested,
      date: selectedReport.asOfDate,
    };
    let maxValue = {
      value: overallValuation,
      date: selectedReport.asOfDate,
    };
    let maxGain = {
      value: overallValuation - overallInvested,
      date: selectedReport.asOfDate,
    };

    const selectedDateMs = parseDateToMidnightMs(selectedReport.asOfDate);
    const cutoff52WMs = selectedDateMs - 364 * 24 * 60 * 60 * 1000;

    chronologicalReports.forEach((r, idx) => {
      const rDateMs = parseDateToMidnightMs(r.asOfDate);
      if (
        !isNaN(rDateMs) &&
        rDateMs >= cutoff52WMs &&
        rDateMs <= selectedDateMs + 86400000
      ) {
        const tItem = timelineData[idx];
        if (tItem) {
          if (tItem.invested > maxInvested.value) {
            maxInvested = { value: tItem.invested, date: r.asOfDate };
          }
          if (tItem.value > maxValue.value) {
            maxValue = { value: tItem.value, date: r.asOfDate };
          }
          const g = tItem.value - tItem.invested;
          if (g > maxGain.value) {
            maxGain = { value: g, date: r.asOfDate };
          }
        }
      }
    });

    // Benchmark Nifty 50 Spot Index ATH & Current Points
    const bmData = niftyIndexDetails?.data || [];
    const { maxNifty, currentNifty } = getNiftyAthAndCurrentPoints(
      selectedReport.asOfDate,
      bmData
    );

    const athData = calculateAthCorrectionData({
      currentInvested: overallInvested,
      currentValue: overallValuation,
      currentGain: overallValuation - overallInvested,
      currentDate: selectedReport.asOfDate,
      maxInvested,
      maxValue,
      maxGain,
      currentNifty,
      maxNifty,
    });

    const result: DashboardData = {
      reportsList,
      selectedReport,
      totals: {
        invested: overallInvested,
        currentValue: overallValuation,
        gain: overallValuation - overallInvested,
        absoluteReturn:
          overallInvested > 0
            ? ((overallValuation - overallInvested) / overallInvested) * 100
            : 0,
        portfolioXirr,
        benchmarkXirr,
        alpha,
        cagr: currentCagr,
        benchmarkCagr,
      },
      memberSummaries,
      holdings: detailedHoldings,
      categoryAllocation,
      capAllocation,
      amcAllocation,
      metricDeltas,
      timelineData,
      athData,
    };

    dashboardDataCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } finally {
    inFlightDashboardData.delete(cacheKey);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SIP MANDATE ACTIONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Upload and parse a "My SIP's" Excel file, save mandates to DB.
 */
export async function uploadSipAction(
  formData: FormData
): Promise<
  ActionResult<{ inserted?: number; skipped?: number; total?: number }>
> {
  try {
    const file = formData.get("file") as File;
    if (!file) return { success: false, error: "No file uploaded" };

    const buffer = Buffer.from(await file.arrayBuffer());

    const parsed = parseSipExcel(buffer, file.name);

    if (parsed.sips.length === 0) {
      return {
        success: false,
        error:
          "No valid SIP mandates found. Please ensure the uploaded sheet contains a tab with 'SIP' in its name.",
      };
    }

    const { inserted, skipped } = await saveSipMandates(parsed.sips, file.name);

    await purgeAllApplicationCaches(true);
    enqueueMvRefresh("mf_holdings_upload", "mf_report_upload", () =>
      purgeAllApplicationCaches(true)
    );
    return {
      success: true,
      data: { inserted, skipped, total: parsed.sips.length },
    };
  } catch (err: unknown) {
    console.error("SIP Upload Error:", err);
    const errorMsg =
      err instanceof Error ? err.message : "Failed to parse SIP file";
    return { success: false, error: errorMsg };
  }
}

/**
 * Clear all SIP mandates (full reset)
 */
export async function clearSipMandatesAction(): Promise<ActionResult> {
  try {
    await clearSipMandates();
    await purgeAllApplicationCaches(true);
    enqueueMvRefresh("mf_holdings_upload", "mf_report_upload", () =>
      purgeAllApplicationCaches(true)
    );
    return { success: true };
  } catch (err: unknown) {
    const errorMsg =
      err instanceof Error ? err.message : "Failed to clear SIP mandates";
    return { success: false, error: errorMsg };
  }
}

/**
 * Force clear all in-memory caches across the application,
 * invalidate Next.js layout and path caches, and force fresh DB reads.
 */
export async function globalRefreshAction(): Promise<ActionResult> {
  try {
    await purgeAllApplicationCaches(true);
    enqueueMvRefresh("mf_holdings_upload", "mf_report_upload", () =>
      purgeAllApplicationCaches(true)
    );
    return { success: true };
  } catch (err: unknown) {
    console.error("globalRefreshAction Error:", err);
    const errorMsg =
      err instanceof Error ? err.message : "Global refresh failed";
    return { success: false, error: errorMsg };
  }
}

/**
 * Run python incremental NAV & stock sync script and purge caches
 */
export async function syncNavAction(): Promise<
  ActionResult<{ output: string }>
> {
  try {
    const scriptPath = path.join(
      process.cwd(),
      "scripts",
      "sync_latest_nav.py"
    );
    const { stdout, stderr } = await execFileAsync("python3", [scriptPath], {
      cwd: process.cwd(),
      maxBuffer: 15 * 1024 * 1024,
      env: { ...process.env },
    });

    // Invalidate all application caches & revalidate routes
    await purgeAllApplicationCaches(true);
    enqueueMvRefresh("mf_holdings_upload", "mf_report_upload", () =>
      purgeAllApplicationCaches(true)
    );

    return {
      success: true,
      data: { output: stdout || stderr },
    };
  } catch (err: unknown) {
    console.error("syncNavAction Error:", err);
    const errorMsg =
      err instanceof Error ? err.message : "Sync NAV script execution failed";
    return { success: false, error: errorMsg };
  }
}

/**
 * Fetch Financial Year Tracker data for selected FY or default
 */
export async function getFyTrackerDataAction(selectedFyLabel?: string) {
  return getFyTrackerData(selectedFyLabel);
}

/**
 * Check for missing Mutual Fund and Zerodha upload tracker statements
 * across the last 5 active trading days (excluding weekends).
 */
export async function getMissingUploadNotificationsAction(
  forceRefresh: boolean = false
): Promise<ActionResult<NotificationSummary>> {
  if (
    !forceRefresh &&
    notificationsCache &&
    Date.now() - notificationsCache.timestamp < 60_000
  ) {
    return notificationsCache.data;
  }

  if (forceRefresh) {
    notificationsCache = null;
    clearPortfolioServiceCaches();
    clearAllZerodhaCaches();
  }

  try {
    const tradingDays = getLastTradingDays(5);
    const tradingDateKeys = tradingDays.map((d) => d.dateKey);

    // Fetch existing reports using cached repository functions in parallel
    const [mfReportsList, zerodhaReportsList] = await Promise.all([
      getReports(),
      getZerodhaReports(),
    ]);

    const tradingDateSet = new Set(tradingDateKeys);
    const mfDateSet = new Set(
      mfReportsList
        .filter((r) => tradingDateSet.has(r.asOfDate))
        .map((r) => r.asOfDate)
    );
    const zerodhaDateSet = new Set(
      zerodhaReportsList
        .filter((r) => tradingDateSet.has(r.asOfDate))
        .map((r) => r.asOfDate)
    );

    const items: MissingUploadNotification[] = [];

    for (const day of tradingDays) {
      // Check Regular Mutual Fund Portfolio statement
      if (!mfDateSet.has(day.dateKey)) {
        items.push({
          id: `mf-missing-${day.dateKey}`,
          type: "mutual_fund",
          title: "Mutual Fund Portfolio Valuation",
          description: `Missing daily valuation statement for ${day.formattedDate}`,
          dateKey: day.dateKey,
          formattedDate: day.formattedDate,
          dayLabel: day.dayLabel,
          actionUrl: "/uploads",
          isMissing: true,
        });
      }

      // Check Zerodha Portfolio Holdings statement
      if (!zerodhaDateSet.has(day.dateKey)) {
        items.push({
          id: `zerodha-missing-${day.dateKey}`,
          type: "zerodha",
          title: "Zerodha Holdings Statement",
          description: `Missing holdings snapshot statement for ${day.formattedDate}`,
          dateKey: day.dateKey,
          formattedDate: day.formattedDate,
          dayLabel: day.dayLabel,
          actionUrl: "/zerodha?tab=files",
          isMissing: true,
        });
      }
    }

    const mfMissingCount = items.filter((i) => i.type === "mutual_fund").length;
    const zerodhaMissingCount = items.filter(
      (i) => i.type === "zerodha"
    ).length;

    const result: ActionResult<NotificationSummary> = {
      success: true,
      data: {
        totalMissing: items.length,
        mfMissingCount,
        zerodhaMissingCount,
        items,
      },
    };

    notificationsCache = {
      data: result,
      timestamp: Date.now(),
    };

    return result;
  } catch (err: unknown) {
    console.error("getMissingUploadNotificationsAction Error:", err);
    const errorMsg =
      err instanceof Error
        ? err.message
        : "Failed to fetch missing upload notifications";
    return { success: false, error: errorMsg };
  }
}
