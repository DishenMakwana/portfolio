import { db } from "@/db/db";
import {
  msflSchemeNavHistory,
  schemeNavHistory,
  zerodhaSchemeNavHistory,
} from "@/db/schema";
import { desc, sql } from "drizzle-orm";
import { parseDateToMidnightMs } from "@/utils/dates";
import { formatDateDDMMYYYY } from "@/utils/formatters";
import { isIndianMarketOpen } from "@/helpers/tradingDays";
import type {
  AthCorrectionData,
  AthCorrectionMetric,
  AthCalculationInput,
  AthMapCacheEntry,
  NiftyAthCacheEntry,
  AthNavMap,
  MaterializedAthRow,
  MvNavSource,
  Scheme52WeekRangeRow,
} from "@/types/overview";
import type { FundAthMetrics } from "@/types/fund-details";
import { getGlobalCache } from "@/lib/cacheRegistry";
import { scheduleMvRefresh } from "@/lib/mvRefreshManager";

const DAYS_IN_52_WEEKS = 364;
const ATH_CACHE_TTL_MS = 5 * 60 * 1000;
const DB_SCHEMA = process.env.DB_SCHEMA || "portfolio";

async function queryAthFromMaterializedView(
  source: MvNavSource
): Promise<MaterializedAthRow[] | null> {
  try {
    const res = await db.execute<MaterializedAthRow>(
      sql`SELECT scheme_code AS "schemeCode", high_52w_nav AS "athNav", high_52w_date AS "athDate" FROM ${sql.identifier(DB_SCHEMA)}.mv_all_52w_range WHERE source = ${source}`
    );
    return res.rows;
  } catch {
    return null;
  }
}

export async function getAllScheme52WeekRangesFromMv(
  source: MvNavSource
): Promise<Scheme52WeekRangeRow[]> {
  try {
    const res = await db.execute<Scheme52WeekRangeRow>(
      sql`SELECT source, scheme_code AS "schemeCode", high_52w_nav AS "high52wNav", high_52w_date AS "high52wDate", low_52w_nav AS "low52wNav", low_52w_date AS "low52wDate", ath_nav AS "athNav", ath_date AS "athDate" FROM ${sql.identifier(DB_SCHEMA)}.mv_all_52w_range WHERE source = ${source}`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export async function getScheme52WeekRangeFromMv(
  source: MvNavSource,
  schemeCode: string
): Promise<Scheme52WeekRangeRow | null> {
  try {
    const res = await db.execute<Scheme52WeekRangeRow>(
      sql`SELECT source, scheme_code AS "schemeCode", high_52w_nav AS "high52wNav", high_52w_date AS "high52wDate", low_52w_nav AS "low52wNav", low_52w_date AS "low52wDate", ath_nav AS "athNav", ath_date AS "athDate" FROM ${sql.identifier(DB_SCHEMA)}.mv_all_52w_range WHERE source = ${source} AND scheme_code = ${schemeCode} LIMIT 1`
    );
    return res.rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function refreshAthMaterializedViews(): Promise<void> {
  scheduleMvRefresh();
}

const niftyAthCache = getGlobalCache<string, NiftyAthCacheEntry>(
  "ath:niftyAthCache",
  50
);
const schemesAthMapCache = getGlobalCache<string, AthMapCacheEntry>(
  "ath:schemesAthMapCache",
  100
);
const zerodhaSchemesAthMapCache = getGlobalCache<string, AthMapCacheEntry>(
  "ath:zerodhaSchemesAthMapCache",
  100
);
const msflSchemesAthMapCache = getGlobalCache<string, AthMapCacheEntry>(
  "ath:msflSchemesAthMapCache",
  100
);

const inFlightSchemesAthMap = getGlobalCache<string, Promise<AthNavMap>>(
  "ath:inFlightSchemesAthMap",
  50
);
const inFlightZerodhaSchemesAthMap = getGlobalCache<string, Promise<AthNavMap>>(
  "ath:inFlightZerodhaSchemesAthMap",
  50
);
const inFlightMsflSchemesAthMap = getGlobalCache<string, Promise<AthNavMap>>(
  "ath:inFlightMsflSchemesAthMap",
  50
);

/**
 * Calculates the 52-week (364-day) All-Time High from a historical NAV array.
 * If history is shorter than 364 days, falls back gracefully to all available points.
 */
export function calculate52WeekAth(
  history: Array<{ date: string; nav: number | string }>,
  asOfDateStr?: string
): { athNav: number; athDate: string } {
  if (!history || history.length === 0) {
    return { athNav: 0, athDate: asOfDateStr || "" };
  }

  const refMs = asOfDateStr ? parseDateToMidnightMs(asOfDateStr) : Date.now();
  const validRefMs = isNaN(refMs) ? Date.now() : refMs;
  const cutoffMs = validRefMs - DAYS_IN_52_WEEKS * 24 * 60 * 60 * 1000;

  let maxPoint = { nav: 0, date: "" };
  let fallbackPoint = { nav: 0, date: "" };

  for (const pt of history) {
    const val =
      typeof pt.nav === "number" ? pt.nav : parseFloat(String(pt.nav));
    if (isNaN(val) || val <= 0) continue;

    const ptMs = parseDateToMidnightMs(pt.date);
    if (isNaN(ptMs)) continue;

    if (val > fallbackPoint.nav) {
      fallbackPoint = { nav: val, date: pt.date };
    }

    if (ptMs >= cutoffMs && ptMs <= validRefMs + 86400000) {
      if (val > maxPoint.nav) {
        maxPoint = { nav: val, date: pt.date };
      }
    }
  }

  if (maxPoint.nav > 0) {
    return { athNav: maxPoint.nav, athDate: maxPoint.date };
  }
  return { athNav: fallbackPoint.nav, athDate: fallbackPoint.date };
}

function getDaysDifference(curDateStr: string, athDateStr: string): number {
  if (!curDateStr || !athDateStr) return 0;
  const cur = parseDateToMidnightMs(curDateStr);
  const ath = parseDateToMidnightMs(athDateStr);
  if (isNaN(cur) || isNaN(ath) || cur <= 0 || ath <= 0) return 0;
  const diffDays = Math.round((cur - ath) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

export function clearAthCache(): void {
  niftyAthCache.clear();
  schemesAthMapCache.clear();
  zerodhaSchemesAthMapCache.clear();
  inFlightSchemesAthMap.clear();
  inFlightZerodhaSchemesAthMap.clear();
}

export function computeFundAthMetrics(
  currentNav: number,
  athNav: number,
  athDate: string,
  asOfDateStr?: string
): FundAthMetrics {
  const correctionPct = athNav > 0 ? ((currentNav - athNav) / athNav) * 100 : 0;
  const daysSinceAth = asOfDateStr
    ? getDaysDifference(asOfDateStr, athDate)
    : getDaysDifference(new Date().toISOString().slice(0, 10), athDate);

  return {
    athNav,
    athDate,
    athDateFormatted: formatDateDDMMYYYY(athDate),
    currentNav,
    correctionPct: Math.round(correctionPct * 100) / 100,
    daysSinceAth,
    isLumpsumOpportunity: correctionPct <= -5.0,
  };
}

export async function getAllSchemesAthMap(
  asOfDateStr?: string
): Promise<Map<string, { athNav: number; athDate: string }>> {
  const now = Date.now();
  const marketOpen = isIndianMarketOpen();
  const cacheKey = asOfDateStr || "LIVE";
  const cached = schemesAthMapCache.get(cacheKey);

  if (cached) {
    if (!marketOpen || now - cached.timestamp < ATH_CACHE_TTL_MS) {
      return cached.map;
    }
  }

  const inFlight = inFlightSchemesAthMap.get(cacheKey);
  if (inFlight) return inFlight;

  const fetchPromise = (async () => {
    try {
      const mvRows = !asOfDateStr
        ? await queryAthFromMaterializedView("mf")
        : null;

      const rows =
        mvRows && mvRows.length > 0
          ? mvRows
          : await db
              .selectDistinctOn([schemeNavHistory.schemeCode], {
                schemeCode: schemeNavHistory.schemeCode,
                athNav: schemeNavHistory.nav,
                athDate: schemeNavHistory.date,
              })
              .from(schemeNavHistory)
              .where(
                asOfDateStr
                  ? sql`TO_DATE(${schemeNavHistory.date}, 'DD-MM-YYYY') BETWEEN (${asOfDateStr}::date - INTERVAL '364 days') AND ${asOfDateStr}::date`
                  : sql`TO_DATE(${schemeNavHistory.date}, 'DD-MM-YYYY') >= (CURRENT_DATE - INTERVAL '364 days')`
              )
              .orderBy(
                schemeNavHistory.schemeCode,
                desc(schemeNavHistory.nav),
                desc(schemeNavHistory.id)
              );

      const map: AthNavMap = new Map();
      for (const r of rows) {
        map.set(r.schemeCode, { athNav: r.athNav, athDate: r.athDate });
      }

      schemesAthMapCache.set(cacheKey, { map, timestamp: Date.now() });
      return map;
    } finally {
      inFlightSchemesAthMap.delete(cacheKey);
    }
  })();

  inFlightSchemesAthMap.set(cacheKey, fetchPromise);
  return fetchPromise;
}

export async function getAllZerodhaSchemesAthMap(
  asOfDateStr?: string
): Promise<Map<string, { athNav: number; athDate: string }>> {
  const now = Date.now();
  const marketOpen = isIndianMarketOpen();
  const cacheKey = asOfDateStr || "LIVE";
  const cached = zerodhaSchemesAthMapCache.get(cacheKey);

  if (cached) {
    if (!marketOpen || now - cached.timestamp < ATH_CACHE_TTL_MS) {
      return cached.map;
    }
  }

  const inFlight = inFlightZerodhaSchemesAthMap.get(cacheKey);
  if (inFlight) return inFlight;

  const fetchPromiseZerodha = (async () => {
    try {
      const mvRows = !asOfDateStr
        ? await queryAthFromMaterializedView("zerodha")
        : null;

      const rows =
        mvRows && mvRows.length > 0
          ? mvRows
          : await db
              .selectDistinctOn([zerodhaSchemeNavHistory.schemeCode], {
                schemeCode: zerodhaSchemeNavHistory.schemeCode,
                athNav: zerodhaSchemeNavHistory.nav,
                athDate: zerodhaSchemeNavHistory.date,
              })
              .from(zerodhaSchemeNavHistory)
              .where(
                asOfDateStr
                  ? sql`TO_DATE(${zerodhaSchemeNavHistory.date}, 'DD-MM-YYYY') BETWEEN (${asOfDateStr}::date - INTERVAL '364 days') AND ${asOfDateStr}::date`
                  : sql`TO_DATE(${zerodhaSchemeNavHistory.date}, 'DD-MM-YYYY') >= (CURRENT_DATE - INTERVAL '364 days')`
              )
              .orderBy(
                zerodhaSchemeNavHistory.schemeCode,
                desc(zerodhaSchemeNavHistory.nav),
                desc(zerodhaSchemeNavHistory.id)
              );

      const map: AthNavMap = new Map();
      for (const r of rows) {
        map.set(r.schemeCode, { athNav: r.athNav, athDate: r.athDate });
      }

      zerodhaSchemesAthMapCache.set(cacheKey, { map, timestamp: Date.now() });
      return map;
    } finally {
      inFlightZerodhaSchemesAthMap.delete(cacheKey);
    }
  })();

  inFlightZerodhaSchemesAthMap.set(cacheKey, fetchPromiseZerodha);
  return fetchPromiseZerodha;
}

export async function getAllMsflSchemesAthMap(
  asOfDateStr?: string
): Promise<Map<string, { athNav: number; athDate: string }>> {
  const now = Date.now();
  const marketOpen = isIndianMarketOpen();
  const cacheKey = asOfDateStr || "LIVE";
  const cached = msflSchemesAthMapCache.get(cacheKey);

  if (cached) {
    if (!marketOpen || now - cached.timestamp < ATH_CACHE_TTL_MS) {
      return cached.map;
    }
  }

  const inFlight = inFlightMsflSchemesAthMap.get(cacheKey);
  if (inFlight) return inFlight;

  const fetchPromiseMsfl = (async () => {
    try {
      const mvRows = !asOfDateStr
        ? await queryAthFromMaterializedView("msfl")
        : null;

      const rows =
        mvRows && mvRows.length > 0
          ? mvRows
          : await db
              .selectDistinctOn([msflSchemeNavHistory.schemeCode], {
                schemeCode: msflSchemeNavHistory.schemeCode,
                athNav: msflSchemeNavHistory.nav,
                athDate: msflSchemeNavHistory.date,
              })
              .from(msflSchemeNavHistory)
              .where(
                asOfDateStr
                  ? sql`TO_DATE(${msflSchemeNavHistory.date}, 'DD-MM-YYYY') BETWEEN (${asOfDateStr}::date - INTERVAL '364 days') AND ${asOfDateStr}::date`
                  : sql`TO_DATE(${msflSchemeNavHistory.date}, 'DD-MM-YYYY') >= (CURRENT_DATE - INTERVAL '364 days')`
              )
              .orderBy(
                msflSchemeNavHistory.schemeCode,
                desc(msflSchemeNavHistory.nav),
                desc(msflSchemeNavHistory.id)
              );

      const map: AthNavMap = new Map();
      for (const r of rows) {
        map.set(r.schemeCode, { athNav: r.athNav, athDate: r.athDate });
      }

      msflSchemesAthMapCache.set(cacheKey, { map, timestamp: Date.now() });
      return map;
    } finally {
      inFlightMsflSchemesAthMap.delete(cacheKey);
    }
  })();

  inFlightMsflSchemesAthMap.set(cacheKey, fetchPromiseMsfl);
  return fetchPromiseMsfl;
}

export function getNiftyAthAndCurrentPoints(
  asOfDate: string,
  bmData: Array<{ date: string; nav: string }>
): {
  maxNifty: { nav: number; date: string };
  currentNifty: { nav: number; date: string };
} {
  const now = Date.now();
  const marketOpen = isIndianMarketOpen();
  const cacheKey = `${asOfDate}:${bmData.length}:${bmData[0]?.date || ""}:${bmData[bmData.length - 1]?.date || ""}`;
  const cached = niftyAthCache.get(cacheKey);
  if (cached) {
    if (!marketOpen || now - cached.timestamp < ATH_CACHE_TTL_MS) {
      return cached.data;
    }
  }

  let maxNifty = { nav: 0, date: asOfDate };
  let currentNifty = { nav: 0, date: asOfDate };

  if (bmData.length > 0) {
    const ath52W = calculate52WeekAth(bmData, asOfDate);
    maxNifty = { nav: ath52W.athNav, date: ath52W.athDate };

    const sortedBm = [...bmData].sort((a, b) => {
      const t1 = parseDateToMidnightMs(a.date);
      const t2 = parseDateToMidnightMs(b.date);
      return t2 - t1;
    });

    if (sortedBm.length > 0) {
      currentNifty = {
        nav: parseFloat(sortedBm[0].nav),
        date: sortedBm[0].date,
      };
    }
  }

  const result = { maxNifty, currentNifty };
  niftyAthCache.set(cacheKey, { data: result, timestamp: now });
  return result;
}

/**
 * Computes All-Time High (ATH) to current value correction metrics.
 */
export function calculateAthCorrectionData(
  input: AthCalculationInput
): AthCorrectionData {
  // 1. Total Investment
  const invDiff = input.currentInvested - input.maxInvested.value;
  const invDiffPct =
    input.maxInvested.value > 0 ? (invDiff / input.maxInvested.value) * 100 : 0;
  const invDayDiff = getDaysDifference(
    input.currentDate,
    input.maxInvested.date
  );

  const totalInvestment: AthCorrectionMetric = {
    title: "Total Investment",
    currentValue: input.currentInvested,
    currentDate: formatDateDDMMYYYY(input.currentDate),
    athValue: input.maxInvested.value,
    athDate: formatDateDDMMYYYY(input.maxInvested.date),
    dayDiff: invDayDiff,
    diff: invDiff,
    diffPercent: invDiffPct,
    isCurrency: true,
    subtitle: "Capital Deployed",
  };

  // 2. Current Value (Portfolio Valuation)
  const valDiff = input.currentValue - input.maxValue.value;
  const valDiffPct =
    input.maxValue.value > 0 ? (valDiff / input.maxValue.value) * 100 : 0;
  const valDayDiff = getDaysDifference(input.currentDate, input.maxValue.date);

  const currentValue: AthCorrectionMetric = {
    title: "Portfolio Valuation",
    currentValue: input.currentValue,
    currentDate: formatDateDDMMYYYY(input.currentDate),
    athValue: input.maxValue.value,
    athDate: formatDateDDMMYYYY(input.maxValue.date),
    dayDiff: valDayDiff,
    diff: valDiff,
    diffPercent: valDiffPct,
    isCurrency: true,
    subtitle: "All-Time High Correction",
  };

  // 3. Total Gain (Unrealized Profit)
  const gainDiff = input.currentGain - input.maxGain.value;
  const gainDiffPct =
    Math.abs(input.maxGain.value) > 0
      ? (gainDiff / Math.abs(input.maxGain.value)) * 100
      : 0;
  const gainDayDiff = getDaysDifference(input.currentDate, input.maxGain.date);

  const gain: AthCorrectionMetric = {
    title: "Total Gain",
    currentValue: input.currentGain,
    currentDate: formatDateDDMMYYYY(input.currentDate),
    athValue: input.maxGain.value,
    athDate: formatDateDDMMYYYY(input.maxGain.date),
    dayDiff: gainDayDiff,
    diff: gainDiff,
    diffPercent: gainDiffPct,
    isCurrency: true,
    subtitle: "Peak Profit Drawdown",
  };

  // 4. Nifty 50 Index (Spot Index)
  const niftyDiff = input.currentNifty.nav - input.maxNifty.nav;
  const niftyDiffPct =
    input.maxNifty.nav > 0 ? (niftyDiff / input.maxNifty.nav) * 100 : 0;
  const niftyDayDiff = getDaysDifference(
    input.currentNifty.date,
    input.maxNifty.date
  );

  const niftyIndex: AthCorrectionMetric = {
    title: "Nifty 50 Index",
    currentValue: input.currentNifty.nav,
    currentDate: formatDateDDMMYYYY(input.currentNifty.date),
    athValue: input.maxNifty.nav,
    athDate: formatDateDDMMYYYY(input.maxNifty.date),
    dayDiff: niftyDayDiff,
    diff: niftyDiff,
    diffPercent: niftyDiffPct,
    isCurrency: false,
    subtitle: "NSE Benchmark Spot Index",
  };

  return {
    totalInvestment,
    currentValue,
    gain,
    niftyIndex,
  };
}
