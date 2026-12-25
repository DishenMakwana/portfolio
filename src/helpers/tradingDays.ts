import { toDateKey } from "@/utils/dates";
import { MARKET_HOURS_CACHE_TTL_MS } from "@/data/api";
import type { TradingDayInfo } from "@/types/portfolio";

const OFF_MARKET_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Returns the last N completed trading days (strictly prior to today,
 * Monday to Friday, skipping Saturday and Sunday) in Indian Standard Time (Asia/Kolkata).
 * Statements are uploaded on the next day, so today's date is excluded.
 */
export function getLastTradingDays(
  count: number = 5,
  refDate: Date = new Date()
): TradingDayInfo[] {
  // Convert refDate to IST midnight
  const istStr = refDate.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  const istDate = new Date(istStr);

  const todayMidnight = new Date(
    istDate.getFullYear(),
    istDate.getMonth(),
    istDate.getDate()
  );

  const yesterdayMidnight = new Date(todayMidnight);
  yesterdayMidnight.setDate(yesterdayMidnight.getDate() - 1);

  const yesterdayKey = toDateKey(yesterdayMidnight);

  const tradingDays: TradingDayInfo[] = [];
  // Start strictly from yesterday / previous day (do not consider today)
  const candidate = new Date(yesterdayMidnight);

  // Search back up to 30 calendar days to collect the required number of trading days
  for (let i = 0; i < 30 && tradingDays.length < count; i++) {
    const dayOfWeek = candidate.getDay();
    // Monday (1) to Friday (5) are trading days
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      const dateKey = toDateKey(candidate);
      const dayName = WEEKDAY_NAMES[dayOfWeek];
      const dayNum = candidate.getDate();
      const monthName = MONTH_NAMES[candidate.getMonth()];
      const year = candidate.getFullYear();

      let dayLabel = `${dayName}, ${dayNum} ${monthName}`;
      let formattedDate = `${dayName}, ${dayNum} ${monthName} ${year}`;

      if (dateKey === yesterdayKey) {
        dayLabel = "Yesterday";
        formattedDate = `Yesterday (${dayNum} ${monthName} ${year})`;
      }

      tradingDays.push({
        date: new Date(candidate),
        dateKey,
        dayLabel,
        formattedDate,
      });
    }
    candidate.setDate(candidate.getDate() - 1);
  }

  return tradingDays;
}

/**
 * Checks if the Indian stock market (NSE / BSE) is currently in an active trading session.
 * Active session: Monday to Friday between 09:00 AM and 03:40 PM IST (Asia/Kolkata).
 */
export function isIndianMarketOpen(refDate: Date = new Date()): boolean {
  const istStr = refDate.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  const istDate = new Date(istStr);
  const day = istDate.getDay(); // 0 = Sun, 1 = Mon, ..., 5 = Fri, 6 = Sat
  if (day === 0 || day === 6) return false;

  const hours = istDate.getHours();
  const minutes = istDate.getMinutes();
  const timeInMinutes = hours * 60 + minutes;

  // 09:00 AM is 540 min, 03:40 PM (15:40) is 940 min
  return timeInMinutes >= 540 && timeInMinutes <= 940;
}

export interface TimedCacheEntry<T> {
  data: T;
  expiresAt: number;
}

function getMarketAwareCacheTtlMs(): number {
  return isIndianMarketOpen()
    ? MARKET_HOURS_CACHE_TTL_MS
    : OFF_MARKET_CACHE_TTL_MS;
}

export function getTimedCacheValue<K, T>(
  cache: Map<K, TimedCacheEntry<T>>,
  key: K
): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

export function setTimedCacheValue<K, T>(
  cache: Map<K, TimedCacheEntry<T>>,
  key: K,
  data: T,
  ttlMs?: number
): void {
  cache.set(key, {
    data,
    expiresAt: Date.now() + (ttlMs ?? getMarketAwareCacheTtlMs()),
  });
}
