import { cache } from "react";
import type { ActionResult, BullionRatesResponse } from "@/types/portfolio";
import axios from "axios";
import type {
  BinanceTickerResponse,
  BullionCache,
  BullionRates,
  FxRatesResponse,
  YahooChartResponse,
} from "@/types/bullion";
import { db } from "@/db/db";
import { bullionHistory } from "@/db/schema";
import { asc } from "drizzle-orm";
import {
  createBullionChartData,
  createBullionRatesFromHistory,
} from "@/helpers/bullion";
import { getGlobalCache } from "@/lib/cacheRegistry";
import {
  getTimedCacheValue,
  setTimedCacheValue,
  type TimedCacheEntry,
} from "@/helpers/tradingDays";

const bullionCache = getGlobalCache<string, BullionCache>("bullion:rates");
const bullionTimedCache = getGlobalCache<
  string,
  TimedCacheEntry<BullionRatesResponse>
>("bullion:timedRates", 2);

const BULLION_HISTORY_COLUMNS = {
  date: bullionHistory.date,
  timestamp: bullionHistory.timestamp,
  goldPrice: bullionHistory.goldPrice,
  silverPrice: bullionHistory.silverPrice,
  platinumPrice: bullionHistory.platinumPrice,
};

function getBullionCacheState(): BullionCache {
  const existing = bullionCache.get("current");
  if (existing) return existing;
  const initial: BullionCache = {
    rates: null,
    chartData: null,
    lastFetched: 0,
  };
  bullionCache.set("current", initial);
  return initial;
}

function updateBullionCacheState(state: Partial<BullionCache>): void {
  const current = getBullionCacheState();
  const next = { ...current, ...state };
  bullionCache.set("current", next);
  if (next.rates && next.chartData) {
    setTimedCacheValue(
      bullionTimedCache,
      "current",
      {
        rates: next.rates,
        chartData: next.chartData,
        isThrottled: false,
      },
      CACHE_TTL
    );
  }
}

const inFlightBullionCache = getGlobalCache<
  string,
  Promise<ActionResult<BullionRatesResponse>>
>("bullion:inFlightPromise");
const inFlightBullionBgRefresh = getGlobalCache<string, Promise<void>>(
  "bullion:inFlightBgRefresh"
);

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes in ms
const MIN_EXTERNAL_INTERVAL = 60 * 1000; // 60 seconds minimum between external API attempts
const PROVIDER_COOLDOWN_MS = 5 * 60 * 1000; // 5-minute backoff when a provider returns HTTP 429
const EXTERNAL_TIMEOUT_MS = 10000;
const EXTERNAL_RETRIES = 2;
const EXTERNAL_RETRY_BACKOFF_MS = 1000;
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

let lastExternalFetchTime = 0;
let yahooCooldownUntil = 0;
let coingeckoCooldownUntil = 0;

const GRAMS_PER_TROY_ONCE = 31.1034768;

// Indian retail overhead multipliers (duty, handling, margins)
const GOLD_INDIA_MULTIPLIER = 1.15626;
const SILVER_INDIA_MULTIPLIER = 1.3072;

async function axiosGetWithRetry<T>(
  url: string,
  timeoutMs: number,
  extraHeaders?: Record<string, string>
): Promise<T> {
  let retryCount = 0;

  while (true) {
    try {
      const response = await axios.get<T>(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": USER_AGENT,
          ...(extraHeaders || {}),
        },
        timeout: timeoutMs,
      });
      return response.data;
    } catch (error: unknown) {
      if (axios.isAxiosError(error) && error.response?.status === 429) {
        // Fast-fail on rate limit to trigger immediate failover to next provider/tier
        throw error;
      }

      if (retryCount >= EXTERNAL_RETRIES) {
        throw error;
      }

      retryCount += 1;
      const delay = EXTERNAL_RETRY_BACKOFF_MS * 2 ** (retryCount - 1);
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.warn(
        `[BULLION RETRY] Request failed (${retryCount}/${EXTERNAL_RETRIES}). Retrying in ${delay}ms: ${errorMsg}`
      );
      await new Promise<void>((resolve) => setTimeout(resolve, delay));
    }
  }
}

/**
 * Fetches a single symbol from Yahoo Finance with automatic failover between query1 and query2.
 */
async function fetchYahooSymbol(
  symbol: string,
  preferQuery2 = false
): Promise<YahooChartResponse> {
  const primaryDomain = preferQuery2 ? "query2" : "query1";
  const fallbackDomain = preferQuery2 ? "query1" : "query2";

  try {
    return await axiosGetWithRetry<YahooChartResponse>(
      `https://${primaryDomain}.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=5d`,
      EXTERNAL_TIMEOUT_MS
    );
  } catch (primaryErr) {
    if (
      axios.isAxiosError(primaryErr) &&
      (primaryErr.response?.status === 429 || !primaryErr.response)
    ) {
      // Primary domain rate-limited or unreachable; failover to secondary domain
      return await axiosGetWithRetry<YahooChartResponse>(
        `https://${fallbackDomain}.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=5d`,
        EXTERNAL_TIMEOUT_MS
      );
    }
    throw primaryErr;
  }
}

/**
 * 1st Place (Primary): Fetch live rates from Yahoo Finance
 * Balances requests across query1 and query2 with automatic mutual failover.
 * COMEX Gold (GC=F), COMEX Silver (SI=F), NYMEX Platinum (PL=F) & USD/INR (USDINR=X)
 */
async function fetchLiveFromYahoo(): Promise<BullionRates> {
  const [siData, gcData, plData, inrData] = await Promise.all([
    fetchYahooSymbol("SI=F", true),
    fetchYahooSymbol("GC=F", false),
    fetchYahooSymbol("PL=F", true),
    fetchYahooSymbol("USDINR=X", false),
  ]);

  const siMeta = siData.chart?.result?.[0]?.meta;
  const gcMeta = gcData.chart?.result?.[0]?.meta;
  const plMeta = plData.chart?.result?.[0]?.meta;
  const inrMeta = inrData.chart?.result?.[0]?.meta;

  const siPrice = siMeta?.regularMarketPrice;
  const gcPrice = gcMeta?.regularMarketPrice;
  const plPrice = plMeta?.regularMarketPrice;
  const inrRate = inrMeta?.regularMarketPrice;

  if (!siPrice || !gcPrice || !inrRate) {
    throw new Error("Invalid or missing price data from Yahoo Finance");
  }

  const goldOunceINR = gcPrice * inrRate;
  const silverOunceINR = siPrice * inrRate;

  const gold24K = Math.round(
    (goldOunceINR / GRAMS_PER_TROY_ONCE) * GOLD_INDIA_MULTIPLIER
  );
  const silver999 = parseFloat(
    ((silverOunceINR / GRAMS_PER_TROY_ONCE) * SILVER_INDIA_MULTIPLIER).toFixed(
      4
    )
  );

  // Use live PL=F if available, otherwise calibrate against gold
  const platinumPT950 = plPrice
    ? Math.round(((plPrice * inrRate) / GRAMS_PER_TROY_ONCE) * 0.671)
    : Math.round(gold24K * 0.2127);

  const gcPrev = gcMeta?.chartPreviousClose ?? gcMeta?.previousClose ?? gcPrice;
  const siPrev = siMeta?.chartPreviousClose ?? siMeta?.previousClose ?? siPrice;
  const plPrev = plMeta?.chartPreviousClose ?? plMeta?.previousClose ?? plPrice;

  const goldPrevGram =
    ((gcPrev * inrRate) / GRAMS_PER_TROY_ONCE) * GOLD_INDIA_MULTIPLIER;
  const goldTodayGram =
    (goldOunceINR / GRAMS_PER_TROY_ONCE) * GOLD_INDIA_MULTIPLIER;
  const goldChange = Math.round(goldTodayGram - goldPrevGram);

  const silverPrevGram =
    ((siPrev * inrRate) / GRAMS_PER_TROY_ONCE) * SILVER_INDIA_MULTIPLIER;
  const silverTodayGram =
    (silverOunceINR / GRAMS_PER_TROY_ONCE) * SILVER_INDIA_MULTIPLIER;
  const silverChange = parseFloat(
    (silverTodayGram - silverPrevGram).toFixed(4)
  );

  const platinumChange =
    plPrice && plPrev
      ? Math.round(
          (((plPrice - plPrev) * inrRate) / GRAMS_PER_TROY_ONCE) * 0.671
        )
      : parseFloat((goldChange * 0.2127).toFixed(2));

  const todayDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return {
    asOfDate: todayDate,
    gold: {
      "24K": gold24K,
      "22K": Math.round((gold24K * 22) / 24),
      "18K": Math.round((gold24K * 18) / 24) + 2,
      change: goldChange,
    },
    silver: {
      "999": silver999,
      "925": parseFloat((silver999 * 0.925).toFixed(4)),
      "800": parseFloat((silver999 * 0.8).toFixed(4)),
      change: silverChange,
    },
    platinum: {
      PT950: platinumPT950,
      PT900: Math.round(platinumPT950 * 0.9474),
      PT850: Math.round(platinumPT950 * 0.8947),
      change: platinumChange,
    },
  };
}

/**
 * 2nd Place (Secondary Fallback): Binance PAXG (Gold Spot) + Open Exchange Rates (USD/INR)
 * High-capacity tier (1,200 req/min limit on Binance, zero key needed).
 */
async function fetchLiveFromBinanceAndFx(): Promise<BullionRates> {
  const [paxgData, fxData] = await Promise.all([
    axiosGetWithRetry<BinanceTickerResponse>(
      "https://api.binance.com/api/v3/ticker/price?symbol=PAXGUSDT",
      EXTERNAL_TIMEOUT_MS
    ),
    axiosGetWithRetry<FxRatesResponse>(
      "https://open.er-api.com/v6/latest/USD",
      EXTERNAL_TIMEOUT_MS
    ).catch(async () => {
      // Fallback exchange rate provider if open.er-api.com is unreachable
      const frankfurter = await axiosGetWithRetry<{
        rates?: { INR?: number };
      }>(
        "https://api.frankfurter.app/latest?from=USD&to=INR",
        EXTERNAL_TIMEOUT_MS
      );
      return { rates: frankfurter.rates || {} };
    }),
  ]);

  const goldUsd = parseFloat(paxgData.price);
  const inrRate = fxData.rates?.["INR"];

  if (!goldUsd || isNaN(goldUsd) || !inrRate || isNaN(inrRate)) {
    throw new Error("Invalid price data from Binance or FX provider");
  }

  const goldOunceINR = goldUsd * inrRate;
  const gold24K = Math.round(
    (goldOunceINR / GRAMS_PER_TROY_ONCE) * GOLD_INDIA_MULTIPLIER
  );

  // Derive silver based on historical Gold/Silver spot ratio (~82.5:1)
  const estimatedSilverOunceINR = goldOunceINR / 82.5;
  const silver999 = parseFloat(
    (
      (estimatedSilverOunceINR / GRAMS_PER_TROY_ONCE) *
      SILVER_INDIA_MULTIPLIER
    ).toFixed(4)
  );
  const platinumPT950 = Math.round(gold24K * 0.2127);

  const todayDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return {
    asOfDate: todayDate,
    gold: {
      "24K": gold24K,
      "22K": Math.round((gold24K * 22) / 24),
      "18K": Math.round((gold24K * 18) / 24) + 2,
      change: 0,
    },
    silver: {
      "999": silver999,
      "925": parseFloat((silver999 * 0.925).toFixed(4)),
      "800": parseFloat((silver999 * 0.8).toFixed(4)),
      change: 0,
    },
    platinum: {
      PT950: platinumPT950,
      PT900: Math.round(platinumPT950 * 0.9474),
      PT850: Math.round(platinumPT950 * 0.8947),
      change: 0,
    },
  };
}

/**
 * 3rd Place (Tertiary Fallback): Fetch live rates from CoinGecko API
 * Supports optional COINGECKO_API_KEY environment variable.
 */
async function fetchLiveFromCoinGecko(): Promise<BullionRates> {
  const extraHeaders: Record<string, string> = {};
  if (process.env.COINGECKO_API_KEY) {
    extraHeaders["x-cg-demo-api-key"] = process.env.COINGECKO_API_KEY;
  }

  const priceData = await axiosGetWithRetry<Record<string, { inr?: number }>>(
    "https://api.coingecko.com/api/v3/simple/price?ids=pax-gold,kinesis-silver&vs_currencies=inr&precision=4",
    EXTERNAL_TIMEOUT_MS,
    extraHeaders
  );

  const goldOunceINR: number | undefined = priceData["pax-gold"]?.inr;
  const silverOunceINR: number | undefined = priceData["kinesis-silver"]?.inr;

  if (!goldOunceINR || !silverOunceINR) {
    throw new Error("Invalid or empty data format from CoinGecko");
  }

  const gold24K = Math.round(
    (goldOunceINR / GRAMS_PER_TROY_ONCE) * GOLD_INDIA_MULTIPLIER
  );
  const silver999 = parseFloat(
    ((silverOunceINR / GRAMS_PER_TROY_ONCE) * SILVER_INDIA_MULTIPLIER).toFixed(
      4
    )
  );
  const platinumPT950 = Math.round(gold24K * 0.2127);

  const todayDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return {
    asOfDate: todayDate,
    gold: {
      "24K": gold24K,
      "22K": Math.round((gold24K * 22) / 24),
      "18K": Math.round((gold24K * 18) / 24) + 2,
      change: 0,
    },
    silver: {
      "999": silver999,
      "925": parseFloat((silver999 * 0.925).toFixed(4)),
      "800": parseFloat((silver999 * 0.8).toFixed(4)),
      change: 0,
    },
    platinum: {
      PT950: platinumPT950,
      PT900: Math.round(platinumPT950 * 0.9474),
      PT850: Math.round(platinumPT950 * 0.8947),
      change: 0,
    },
  };
}

async function refreshBullionFromExternalSources(): Promise<BullionRates | null> {
  const now = Date.now();
  lastExternalFetchTime = now;

  // 1. Primary: Yahoo Finance (query1/query2 dual-domain)
  if (now >= yahooCooldownUntil) {
    try {
      return await fetchLiveFromYahoo();
    } catch (yahooError) {
      if (
        axios.isAxiosError(yahooError) &&
        yahooError.response?.status === 429
      ) {
        yahooCooldownUntil = Date.now() + PROVIDER_COOLDOWN_MS;
      }
      const yahooMsg =
        yahooError instanceof Error ? yahooError.message : String(yahooError);
      console.warn(
        "[BULLION SERVICE] Yahoo Finance failed; attempting Binance/FX fallback:",
        yahooMsg
      );
    }
  }

  // 2. Secondary: Binance PAXG + FX Rates (1,200 req/min limit, 99.99% uptime)
  try {
    return await fetchLiveFromBinanceAndFx();
  } catch (binanceError) {
    const binanceMsg =
      binanceError instanceof Error
        ? binanceError.message
        : String(binanceError);
    console.warn(
      "[BULLION SERVICE] Binance/FX fallback failed; attempting CoinGecko fallback:",
      binanceMsg
    );
  }

  // 3. Tertiary: CoinGecko (skipped if currently cooling down from HTTP 429)
  if (now >= coingeckoCooldownUntil) {
    try {
      return await fetchLiveFromCoinGecko();
    } catch (cgError) {
      if (axios.isAxiosError(cgError) && cgError.response?.status === 429) {
        coingeckoCooldownUntil = Date.now() + PROVIDER_COOLDOWN_MS;
      }
      const cgMsg =
        cgError instanceof Error ? cgError.message : String(cgError);
      console.warn(
        "[BULLION SERVICE] CoinGecko fallback failed; falling back to DB:",
        cgMsg
      );
    }
  }

  // 4. Return null to cleanly fallback to stored PostgreSQL bullion_history
  return null;
}

async function upsertBullionRates(rates: BullionRates): Promise<void> {
  const todayDateIso = new Date().toISOString().split("T")[0];
  const todayTimestamp = Date.now();
  try {
    await db
      .insert(bullionHistory)
      .values({
        date: todayDateIso,
        timestamp: todayTimestamp,
        goldPrice: rates.gold["24K"],
        silverPrice: rates.silver["999"],
        platinumPrice: rates.platinum["PT950"],
      })
      .onConflictDoUpdate({
        target: bullionHistory.date,
        set: {
          goldPrice: rates.gold["24K"],
          silverPrice: rates.silver["999"],
          platinumPrice: rates.platinum["PT950"],
          timestamp: todayTimestamp,
          updatedAt: new Date(),
        },
      });
  } catch (dbErr) {
    console.warn("[BULLION SERVICE] Database UPSERT warning:", dbErr);
  }
}

/**
 * Fetch and process live bullion prices with DB-first SWR on cold start,
 * Yahoo Finance as Primary, CoinGecko as Secondary Fallback, and PostgreSQL UPSERT.
 */
export const getBullionData = cache(async function getBullionData(
  forceRefresh = false,
  _days: string | number = 365
): Promise<ActionResult<BullionRatesResponse>> {
  const now = Date.now();
  const cache = getBullionCacheState();

  const canMakeExternalCall =
    !cache.rates ||
    !cache.chartData ||
    now - lastExternalFetchTime >= MIN_EXTERNAL_INTERVAL;

  const has52WeekData =
    Boolean(cache.chartData && cache.chartData.length >= 300) &&
    (() => {
      const firstTs = cache.chartData?.[0]?.timestamp;
      const lastTs = cache.chartData?.[cache.chartData.length - 1]?.timestamp;
      if (!firstTs || !lastTs) return false;
      return lastTs - firstTs >= 350 * 24 * 60 * 60 * 1000;
    })();

  if (cache.rates && cache.chartData && has52WeekData) {
    const timedHit = getTimedCacheValue(bullionTimedCache, "current");
    if (timedHit && !forceRefresh) {
      return {
        success: true,
        data: timedHit,
      };
    }
    if (forceRefresh && !canMakeExternalCall) {
      return {
        success: true,
        data: {
          rates: cache.rates,
          chartData: cache.chartData,
          isThrottled: true,
        },
      };
    }
  }

  const inFlight = inFlightBullionCache.get("rates");
  if (!forceRefresh && inFlight) {
    return inFlight;
  }

  const promise = (async (): Promise<ActionResult<BullionRatesResponse>> => {
    // Fast path on cold start: query PostgreSQL history immediately instead of blocking on Yahoo/CoinGecko
    if (!forceRefresh) {
      try {
        const dbRecords = await db
          .select(BULLION_HISTORY_COLUMNS)
          .from(bullionHistory)
          .orderBy(asc(bullionHistory.timestamp));

        if (dbRecords.length > 0) {
          const chartData = createBullionChartData(dbRecords);
          const dbRates = createBullionRatesFromHistory(dbRecords);
          const latestTs = dbRecords[dbRecords.length - 1].timestamp;
          const isDbFresh = now - latestTs < CACHE_TTL;

          updateBullionCacheState({
            rates: dbRates,
            chartData,
            lastFetched: now,
          });

          if (!isDbFresh && !inFlightBullionBgRefresh.has("refresh")) {
            const bgPromise = (async () => {
              const liveRates = await refreshBullionFromExternalSources();
              if (liveRates) {
                await upsertBullionRates(liveRates);
                const freshRecords = await db
                  .select(BULLION_HISTORY_COLUMNS)
                  .from(bullionHistory)
                  .orderBy(asc(bullionHistory.timestamp));
                updateBullionCacheState({
                  rates: liveRates,
                  chartData: createBullionChartData(freshRecords),
                  lastFetched: Date.now(),
                });
              }
            })()
              .catch((err) => console.warn("[BG BULLION REFRESH ERROR]", err))
              .finally(() => {
                inFlightBullionBgRefresh.delete("refresh");
              });
            inFlightBullionBgRefresh.set("refresh", bgPromise);
          }

          return {
            success: true,
            data: {
              rates: dbRates,
              chartData,
              isThrottled: false,
              isStale: !isDbFresh,
            },
          };
        }
      } catch (dbErr) {
        console.warn("[BULLION SERVICE] Cold DB read warning:", dbErr);
      }
    }

    // Force refresh or empty DB: fetch live rates & historical DB rows concurrently
    const [liveRates, existingDbRecords] = await Promise.all([
      refreshBullionFromExternalSources(),
      db
        .select(BULLION_HISTORY_COLUMNS)
        .from(bullionHistory)
        .orderBy(asc(bullionHistory.timestamp))
        .catch(() => []),
    ]);

    let rates = liveRates;
    let isStale = false;
    let dbRecords = existingDbRecords;

    if (rates) {
      await upsertBullionRates(rates);
      dbRecords = await db
        .select(BULLION_HISTORY_COLUMNS)
        .from(bullionHistory)
        .orderBy(asc(bullionHistory.timestamp));
    } else if (dbRecords.length > 0) {
      rates = createBullionRatesFromHistory(dbRecords);
      isStale = true;
    }

    if (!rates) {
      return {
        success: false,
        error: "Unable to retrieve bullion prices from any source or database.",
      };
    }

    const chartData =
      dbRecords.length > 0 ? createBullionChartData(dbRecords) : [];

    updateBullionCacheState({
      rates,
      chartData,
      lastFetched: Date.now(),
    });

    return {
      success: true,
      data: {
        rates,
        chartData,
        isThrottled: false,
        isStale,
      },
    };
  })();

  inFlightBullionCache.set("rates", promise);

  try {
    return await promise;
  } finally {
    inFlightBullionCache.delete("rates");
  }
});
