import { cache } from "react";
import { inArray } from "drizzle-orm";
import { db } from "@/db/db";
import { schemeNavHistory } from "@/db/schema";
import { getGlobalCache } from "@/lib/cacheRegistry";
import {
  getReports,
  getReportHoldings,
  getRawTransactionsWithMeta,
  getSchemes,
} from "@/lib/portfolioService";
import { buildJourneyTimelineData } from "@/helpers/journey";
import type {
  InvestmentJourneyData,
  JourneyTimeframeFilter,
  SchemeNavPoint,
  JourneyReportItem,
  CachedJourneyEntry,
} from "@/types/journey";
import type { HoldingDetails } from "@/types/portfolio";
import type { RawTransactionWithMeta } from "@/types/transactions";

const JOURNEY_CACHE_TTL_MS = 5 * 60 * 1000; // 5 mins

const journeyDataCache = getGlobalCache<string, CachedJourneyEntry>(
  "portfolio:journeyData"
);
const inFlightJourneyData = getGlobalCache<
  string,
  Promise<InvestmentJourneyData>
>("portfolio:inFlightJourneyData");

const navHistoryIndexCache = getGlobalCache<
  string,
  Map<string, SchemeNavPoint[]>
>("portfolio:journeySchemeNavIndex");
const inFlightNavHistoryIndex = getGlobalCache<
  string,
  Promise<Map<string, SchemeNavPoint[]>>
>("portfolio:inFlightJourneySchemeNavIndex");

export function clearJourneyCache(): void {
  journeyDataCache.clear();
  inFlightJourneyData.clear();
  navHistoryIndexCache.clear();
  inFlightNavHistoryIndex.clear();
}

async function getCachedJourneyNavMap(
  schemeCodes?: string[]
): Promise<Map<string, SchemeNavPoint[]>> {
  const hasFilter = Boolean(schemeCodes && schemeCodes.length > 0);
  const cacheKey = hasFilter
    ? `filtered:${schemeCodes!.slice().sort().join(",")}`
    : "all";
  const cached = navHistoryIndexCache.get(cacheKey);
  if (cached) return cached;

  const inFlight = inFlightNavHistoryIndex.get(cacheKey);
  if (inFlight) return inFlight;

  const promise = (async () => {
    const baseQuery = db
      .select({
        schemeCode: schemeNavHistory.schemeCode,
        date: schemeNavHistory.date,
        nav: schemeNavHistory.nav,
      })
      .from(schemeNavHistory);

    const navRows = hasFilter
      ? await baseQuery.where(
          inArray(schemeNavHistory.schemeCode, schemeCodes!)
        )
      : await baseQuery;

    const map = new Map<string, SchemeNavPoint[]>();
    for (const row of navRows) {
      if (!row.schemeCode || !row.date || !row.nav) continue;
      const [dd, mm, yyyy] = row.date.split("-");
      if (!dd || !mm || !yyyy) continue;
      const isoDate = `${yyyy}-${mm}-${dd}`;
      let list = map.get(row.schemeCode);
      if (!list) {
        list = [];
        map.set(row.schemeCode, list);
      }
      list.push({ date: isoDate, nav: row.nav });
    }

    for (const list of map.values()) {
      list.sort((a, b) => a.date.localeCompare(b.date));
    }

    navHistoryIndexCache.set(cacheKey, map);
    return map;
  })();

  inFlightNavHistoryIndex.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlightNavHistoryIndex.delete(cacheKey);
  }
}

export const getInvestmentJourneyData = cache(
  async function getInvestmentJourneyData(
    filter: JourneyTimeframeFilter = "current_fy",
    customRange?: { start?: string; end?: string }
  ): Promise<InvestmentJourneyData> {
    const cacheKey = `journey_v5_${filter}_${customRange?.start || ""}_${customRange?.end || ""}`;
    const cached = journeyDataCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < JOURNEY_CACHE_TTL_MS) {
      return cached.data;
    }

    const inFlight = inFlightJourneyData.get(cacheKey);
    if (inFlight) {
      return inFlight;
    }

    const computePromise = (async (): Promise<InvestmentJourneyData> => {
      // Parallel fetching of reports, schemes, holdings, and scoped NAV history
      const reportsListPromise = getReports();
      const schemesPromise = getSchemes();
      const holdingsPromise = reportsListPromise.then((reports) =>
        reports[0] ? getReportHoldings(reports[0].id) : Promise.resolve([])
      );
      const navMapPromise = schemesPromise.then((schemesList) => {
        const activeSchemeCodes = Array.from(
          new Set(
            schemesList
              .map((s) => s.schemeCodeApi)
              .filter((c): c is string => Boolean(c))
          )
        );
        return getCachedJourneyNavMap(activeSchemeCodes);
      });

      const [reportsList, rawTxs, schemesList, navMap, holdings]: [
        JourneyReportItem[],
        RawTransactionWithMeta[],
        Array<{ id: number; schemeCodeApi: string | null }>,
        Map<string, SchemeNavPoint[]>,
        HoldingDetails[],
      ] = await Promise.all([
        reportsListPromise,
        getRawTransactionsWithMeta(),
        schemesPromise,
        navMapPromise,
        holdingsPromise,
      ]);

      const schemeCodeMap = new Map<number, string>();
      for (const s of schemesList) {
        if (s.schemeCodeApi) {
          schemeCodeMap.set(s.id, s.schemeCodeApi);
        }
      }

      const result = buildJourneyTimelineData(
        rawTxs,
        reportsList,
        holdings,
        schemeCodeMap,
        navMap,
        filter,
        customRange
      );

      journeyDataCache.set(cacheKey, { data: result, timestamp: Date.now() });
      return result;
    })();

    inFlightJourneyData.set(cacheKey, computePromise);

    try {
      return await computePromise;
    } finally {
      inFlightJourneyData.delete(cacheKey);
    }
  }
);
