import { db } from "@/db/db";
import { stockFundamentals } from "@/db/schema";
import { asc, eq, inArray } from "drizzle-orm";
import type {
  StockFundamentalsData,
  StockShareholdingEntry,
} from "@/types/stock-fundamentals";
import { execFile } from "child_process";
import path from "path";
import { promisify } from "util";
import { getGlobalCache } from "@/lib/cacheRegistry";
import {
  getTimedCacheValue,
  setTimedCacheValue,
  type TimedCacheEntry,
} from "@/helpers/tradingDays";

const execFileAsync = promisify(execFile);

const fundamentalsMemoryCache = getGlobalCache<
  string,
  TimedCacheEntry<{ data: StockFundamentalsData | null }>
>("stock:fundamentalsMemoryCache");
const inFlightStockFundamentals = getGlobalCache<
  string,
  Promise<StockFundamentalsData | null>
>("stock:inFlightFundamentals");
const allStockFundamentalsCache = getGlobalCache<
  string,
  TimedCacheEntry<Map<string, typeof stockFundamentals.$inferSelect>>
>("stock:allStockFundamentalsCache");
const inFlightAllFundamentals = getGlobalCache<
  string,
  Promise<Map<string, typeof stockFundamentals.$inferSelect>>
>("stock:inFlightAllFundamentals");
const FUNDAMENTALS_CACHE_TTL = 30 * 60 * 1000; // 30 minutes

const STOCK_FUNDAMENTALS_COLUMNS = {
  id: stockFundamentals.id,
  symbol: stockFundamentals.symbol,
  searchId: stockFundamentals.searchId,
  displayName: stockFundamentals.displayName,
  industryName: stockFundamentals.industryName,
  logoUrl: stockFundamentals.logoUrl,
  foundedYear: stockFundamentals.foundedYear,
  managingDirector: stockFundamentals.managingDirector,
  businessSummary: stockFundamentals.businessSummary,
  marketCap: stockFundamentals.marketCap,
  peRatio: stockFundamentals.peRatio,
  pbRatio: stockFundamentals.pbRatio,
  industryPe: stockFundamentals.industryPe,
  debtToEquity: stockFundamentals.debtToEquity,
  roe: stockFundamentals.roe,
  eps: stockFundamentals.eps,
  dividendYield: stockFundamentals.dividendYield,
  bookValue: stockFundamentals.bookValue,
  faceValue: stockFundamentals.faceValue,
  revenueGrowth1Y: stockFundamentals.revenueGrowth1Y,
  revenueGrowth3Y: stockFundamentals.revenueGrowth3Y,
  profitGrowth1Y: stockFundamentals.profitGrowth1Y,
  profitGrowth3Y: stockFundamentals.profitGrowth3Y,
  ebitdaTtm: stockFundamentals.ebitdaTtm,
  ebitdaMargin: stockFundamentals.ebitdaMargin,
  ebitdaGrowth1Y: stockFundamentals.ebitdaGrowth1Y,
  ebitdaGrowth3Y: stockFundamentals.ebitdaGrowth3Y,
  roce: stockFundamentals.roce,
  yearHigh: stockFundamentals.yearHigh,
  yearLow: stockFundamentals.yearLow,
  shareholdingData: stockFundamentals.shareholdingData,
  lastScrapedAt: stockFundamentals.lastScrapedAt,
  createdAt: stockFundamentals.createdAt,
  updatedAt: stockFundamentals.updatedAt,
};

export function clearStockFundamentalsCache(): void {
  fundamentalsMemoryCache.clear();
  inFlightStockFundamentals.clear();
  allStockFundamentalsCache.clear();
  inFlightAllFundamentals.clear();
}

export async function getAllStockFundamentalsMap(): Promise<
  Map<string, typeof stockFundamentals.$inferSelect>
> {
  const cached = getTimedCacheValue(allStockFundamentalsCache, "all");
  if (cached) return cached;

  const inFlight = inFlightAllFundamentals.get("all");
  if (inFlight) return inFlight;

  const promise = (async (): Promise<
    Map<string, typeof stockFundamentals.$inferSelect>
  > => {
    try {
      const rows = await db
        .select(STOCK_FUNDAMENTALS_COLUMNS)
        .from(stockFundamentals)
        .orderBy(asc(stockFundamentals.symbol));
      const map = new Map<string, typeof stockFundamentals.$inferSelect>();
      for (const row of rows) {
        if (!row.symbol) continue;
        const norm = row.symbol.trim().toUpperCase();
        map.set(norm, row);
        const alt = norm.replace(/\.NS$|\.BO$/, "");
        if (!map.has(alt)) {
          map.set(alt, row);
        }
      }
      setTimedCacheValue(
        allStockFundamentalsCache,
        "all",
        map,
        FUNDAMENTALS_CACHE_TTL
      );
      return map;
    } catch (err) {
      console.error(
        "[stockFundamentalsService] Error querying all fundamentals:",
        err
      );
      return new Map();
    } finally {
      inFlightAllFundamentals.delete("all");
    }
  })();

  inFlightAllFundamentals.set("all", promise);
  return promise;
}

function normalizeSymbol(symbol: string): string {
  return symbol.trim().toUpperCase();
}

export async function getCachedStockFundamentals(
  symbol: string
): Promise<StockFundamentalsData | null> {
  const normSym = normalizeSymbol(symbol);
  const cached = getTimedCacheValue(fundamentalsMemoryCache, normSym);
  if (cached) {
    return cached.data;
  }

  const inFlight = inFlightStockFundamentals.get(normSym);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<StockFundamentalsData | null> => {
    try {
      const altSym = normSym.replace(/\.NS$|\.BO$/, "");
      const symbolsToQuery = altSym !== normSym ? [normSym, altSym] : [normSym];

      const rows = await db
        .select(STOCK_FUNDAMENTALS_COLUMNS)
        .from(stockFundamentals)
        .where(inArray(stockFundamentals.symbol, symbolsToQuery));

      const row =
        rows.find((r) => r.symbol === normSym) ||
        rows.find((r) => r.symbol === altSym) ||
        null;

      if (!row) {
        setTimedCacheValue(
          fundamentalsMemoryCache,
          normSym,
          { data: null },
          FUNDAMENTALS_CACHE_TTL
        );
        return null;
      }

      let sh: StockShareholdingEntry | null = null;
      if (row.shareholdingData) {
        try {
          sh = JSON.parse(row.shareholdingData);
        } catch {
          sh = null;
        }
      }

      const res: StockFundamentalsData = {
        ...row,
        shareholding: sh,
      };
      setTimedCacheValue(
        fundamentalsMemoryCache,
        normSym,
        { data: res },
        FUNDAMENTALS_CACHE_TTL
      );
      return res;
    } catch (error) {
      console.error("[stockFundamentalsService] Error querying DB:", error);
      return null;
    } finally {
      inFlightStockFundamentals.delete(normSym);
    }
  })();

  inFlightStockFundamentals.set(normSym, promise);
  return promise;
}

export async function scrapeAndSaveStockFundamentals(
  symbol: string
): Promise<StockFundamentalsData | null> {
  const normSym = normalizeSymbol(symbol);
  const scriptPath = path.join(
    process.cwd(),
    "scripts",
    "scrape_stock_fundamentals.py"
  );

  try {
    const { stdout, stderr } = await execFileAsync(
      "python3",
      [scriptPath, normSym],
      {
        timeout: 45000,
        maxBuffer: 10 * 1024 * 1024,
      }
    );

    if (stderr) {
      console.warn(`[scrapeStockFundamentals] stderr:`, stderr);
    }

    const parsed = JSON.parse(stdout) as StockFundamentalsData;
    if (!parsed || !parsed.displayName) {
      return null;
    }

    // Upsert into DB
    const existing = await db.query.stockFundamentals.findFirst({
      where: eq(stockFundamentals.symbol, normSym),
      columns: { id: true },
    });

    const values = {
      symbol: normSym,
      searchId: parsed.searchId || null,
      displayName: parsed.displayName,
      industryName: parsed.industryName || null,
      logoUrl: parsed.logoUrl || null,
      foundedYear: parsed.foundedYear || null,
      managingDirector: parsed.managingDirector || null,
      businessSummary: parsed.businessSummary || null,
      marketCap: parsed.marketCap || null,
      peRatio: parsed.peRatio ?? null,
      pbRatio: parsed.pbRatio ?? null,
      industryPe: parsed.industryPe ?? null,
      debtToEquity: parsed.debtToEquity ?? null,
      roe: parsed.roe ?? null,
      eps: parsed.eps ?? null,
      dividendYield: parsed.dividendYield ?? null,
      bookValue: parsed.bookValue ?? null,
      faceValue: parsed.faceValue ?? null,
      revenueGrowth1Y: parsed.revenueGrowth1Y || null,
      revenueGrowth3Y: parsed.revenueGrowth3Y || null,
      profitGrowth1Y: parsed.profitGrowth1Y || null,
      profitGrowth3Y: parsed.profitGrowth3Y || null,
      ebitdaTtm: parsed.ebitdaTtm ?? null,
      ebitdaMargin: parsed.ebitdaMargin ?? null,
      ebitdaGrowth1Y: parsed.ebitdaGrowth1Y || null,
      ebitdaGrowth3Y: parsed.ebitdaGrowth3Y || null,
      roce: parsed.roce ?? null,
      yearHigh: parsed.yearHigh ?? null,
      yearLow: parsed.yearLow ?? null,
      shareholdingData: parsed.shareholding
        ? JSON.stringify(parsed.shareholding)
        : null,
      lastScrapedAt: new Date(),
    };

    if (existing) {
      await db
        .update(stockFundamentals)
        .set(values)
        .where(eq(stockFundamentals.symbol, normSym));
    } else {
      await db.insert(stockFundamentals).values(values);
    }

    const savedData: StockFundamentalsData = {
      ...parsed,
      symbol: normSym,
      lastScrapedAt: new Date(),
    };
    setTimedCacheValue(
      fundamentalsMemoryCache,
      normSym,
      { data: savedData },
      FUNDAMENTALS_CACHE_TTL
    );

    return savedData;
  } catch (error) {
    console.error(
      `[stockFundamentalsService] Error scraping ${normSym}:`,
      error
    );
    return null;
  }
}
