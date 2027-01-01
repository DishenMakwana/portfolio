/**
 * Centralized date utility functions.
 */

export const MS_PER_DAY = 86_400_000;

export const MONTH_SHORT_LABELS = [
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
] as const;

export function computeDaysAndDirection(
  lowDate: string | null | undefined,
  highDate: string | null | undefined,
  lowTimestamp?: number,
  highTimestamp?: number
): { days: number | null; direction: "Low → High" | "High → Low" } {
  const tLow =
    lowTimestamp !== undefined
      ? lowTimestamp
      : lowDate
        ? parseToLocalMidnight(lowDate.replace(/\bSept\b/i, "Sep"))?.getTime()
        : undefined;
  const tHigh =
    highTimestamp !== undefined
      ? highTimestamp
      : highDate
        ? parseToLocalMidnight(highDate.replace(/\bSept\b/i, "Sep"))?.getTime()
        : undefined;

  if (
    tLow === undefined ||
    tHigh === undefined ||
    !Number.isFinite(tLow) ||
    !Number.isFinite(tHigh)
  ) {
    return { days: null, direction: "Low → High" };
  }

  return {
    days: Math.round(Math.abs(tHigh - tLow) / MS_PER_DAY),
    direction: tHigh < tLow ? "High → Low" : "Low → High",
  };
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

export function eachMonth(start: Date, end: Date): Date[] {
  const months: Date[] = [];
  let cursor = startOfMonth(start);
  const last = startOfMonth(end);

  while (cursor <= last) {
    months.push(new Date(cursor));
    cursor = addMonths(cursor, 1);
  }

  return months;
}

export function eachDay(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  const cursor = new Date(start);

  while (cursor <= end) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return days;
}

/**
 * Parses a month/year label (e.g. "APR 26") to a Date object for sorting.
 */
export function parseMonthYear(label: string): Date {
  const parts = label.trim().split(/\s+/);
  if (parts.length !== 2) return new Date(0);
  const [m, y] = parts;
  const monthNames = [
    "JAN",
    "FEB",
    "MAR",
    "APR",
    "MAY",
    "JUN",
    "JUL",
    "AUG",
    "SEP",
    "OCT",
    "NOV",
    "DEC",
  ];
  const monthIdx = monthNames.indexOf(m.toUpperCase());
  const year = 2000 + parseInt(y, 10);
  return new Date(year, monthIdx >= 0 ? monthIdx : 0, 1);
}

const PARSED_DATE_CACHE = new Map<string, number>();
const MAX_PARSED_DATE_CACHE_SIZE = 2000;

/**
 * Parses any date string (YYYY-MM-DD, DD-MM-YYYY, ISO) into a Date object strictly at Noon (12:00:00.000 UTC).
 * 100% immune to timezone shifts across all browser and server environments worldwide.
 * Returns an Invalid Date (`NaN`) for empty or unparseable input.
 */
export function parseToLocalMidnight(dateStr: string): Date {
  if (!dateStr) return new Date(NaN);
  const cachedTime = PARSED_DATE_CACHE.get(dateStr);
  if (cachedTime !== undefined) {
    return new Date(cachedTime);
  }

  const clean = dateStr.slice(0, 10);
  const parts = clean.split(/[-/.]/).map(Number);

  let year = 0;
  let month = 0;
  let day = 0;

  let result: Date;
  if (parts.length === 3 && !parts.some(isNaN)) {
    if (parts[0] >= 1000) {
      // YYYY-MM-DD
      year = parts[0];
      month = parts[1];
      day = parts[2];
    } else if (parts[2] >= 1000) {
      // DD-MM-YYYY
      year = parts[2];
      month = parts[1];
      day = parts[0];
    } else {
      return new Date(NaN);
    }
    const mStr = String(month).padStart(2, "0");
    const dStr = String(day).padStart(2, "0");
    result = new Date(`${year}-${mStr}-${dStr}T12:00:00.000Z`);
    if (isNaN(result.getTime())) return new Date(NaN);
  } else {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return new Date(NaN);
    const yStr = d.getUTCFullYear();
    const mStr = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dStr = String(d.getUTCDate()).padStart(2, "0");
    result = new Date(`${yStr}-${mStr}-${dStr}T12:00:00.000Z`);
  }

  if (PARSED_DATE_CACHE.size < MAX_PARSED_DATE_CACHE_SIZE) {
    PARSED_DATE_CACHE.set(dateStr, result.getTime());
  }
  return result;
}

/**
 * Formats a date string to DD-MM-YYYY display format.
 */
export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return "—";
  const cleaned = dateStr.replace(/\//g, "-").trim();
  const parts = cleaned.split("-");
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      // YYYY-MM-DD -> DD-MM-YYYY
      return `${parts[2].padStart(2, "0")}-${parts[1].padStart(2, "0")}-${parts[0]}`;
    }
    if (parts[2].length === 4) {
      // DD-MM-YYYY -> DD-MM-YYYY
      return `${parts[0].padStart(2, "0")}-${parts[1].padStart(2, "0")}-${parts[2]}`;
    }
  }
  return dateStr;
}

/**
 * Normalizes any date string (YYYY-MM-DD, DD-MM-YYYY, or slash formats) to standard YYYY-MM-DD key.
 */
export function normalizeToDateKey(dateStr: string): string {
  if (!dateStr) return dateStr;
  const cleaned = dateStr.replace(/\//g, "-").trim();
  const parts = cleaned.split("-");
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      // YYYY-MM-DD
      return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
    }
    if (parts[2].length === 4) {
      // DD-MM-YYYY -> YYYY-MM-DD
      return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
    }
  }
  return dateStr;
}

/**
 * Parses a date string formatted as DD-MM-YYYY or YYYY-MM-DD into a Date object.
 */
export function parseHistoryDate(dateStr: string): Date {
  return parseToLocalMidnight(dateStr);
}

/**
 * Calculates holding days between a transaction date and asOfDate (or current date).
 * Uses standard day difference (end date - start date).
 */
export function calculateTransactionHoldingDays(
  txDate: string,
  asOfDate?: string | null
): number {
  if (!txDate) return 0;
  const tx = parseHistoryDate(txDate);
  if (isNaN(tx.getTime()) || tx.getTime() === 0) return 0;
  const asOf = asOfDate ? parseHistoryDate(asOfDate) : new Date();
  const targetTime =
    isNaN(asOf.getTime()) || asOf.getTime() === 0 ? Date.now() : asOf.getTime();
  const diffDays = Math.max(
    0,
    Math.round((targetTime - tx.getTime()) / (1000 * 60 * 60 * 24))
  );
  return diffDays;
}

/**
 * Checks if a transaction date string falls within [startDate, endDate] inclusive.
 * Handles YYYY-MM-DD, DD-MM-YYYY, or ISO date strings.
 */
export function isDateInRange(
  dateStr: string,
  startDateStr: string,
  endDateStr: string
): boolean {
  if (!dateStr) return false;
  if (!startDateStr && !endDateStr) return true;

  const txTime = parseToLocalMidnight(dateStr).getTime();
  if (isNaN(txTime) || txTime === 0) return false;

  if (startDateStr) {
    const startTime = parseToLocalMidnight(startDateStr).getTime();
    if (!isNaN(startTime) && startTime > 0 && txTime < startTime) {
      return false;
    }
  }

  if (endDateStr) {
    const endTime = parseToLocalMidnight(endDateStr).getTime();
    if (!isNaN(endTime) && endTime > 0 && txTime > endTime) {
      return false;
    }
  }

  return true;
}

/**
 * Returns preset start and end date YYYY-MM-DD strings for common date range filters.
 */
export function getPresetDateRange(preset: string): {
  start: string;
  end: string;
} {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  const formatDateStr = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  switch (preset) {
    case "today": {
      return { start: formatDateStr(now), end: formatDateStr(now) };
    }
    case "yesterday": {
      const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      return { start: formatDateStr(yest), end: formatDateStr(yest) };
    }
    case "last-7": {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return { start: formatDateStr(start), end: formatDateStr(now) };
    }
    case "this-month": {
      const start = new Date(y, m, 1);
      const end = new Date(y, m + 1, 0);
      return { start: formatDateStr(start), end: formatDateStr(end) };
    }
    case "last-month": {
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0);
      return { start: formatDateStr(start), end: formatDateStr(end) };
    }
    case "last-30": {
      const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return { start: formatDateStr(start), end: formatDateStr(now) };
    }
    case "last-90": {
      const start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      return { start: formatDateStr(start), end: formatDateStr(now) };
    }
    case "this-quarter": {
      const qMonth = Math.floor(m / 3) * 3;
      const start = new Date(y, qMonth, 1);
      const end = new Date(y, qMonth + 3, 0);
      return { start: formatDateStr(start), end: formatDateStr(end) };
    }
    case "this-fy": {
      const startYear = m >= 3 ? y : y - 1;
      const start = new Date(startYear, 3, 1);
      const end = new Date(startYear + 1, 2, 31);
      return { start: formatDateStr(start), end: formatDateStr(end) };
    }
    case "last-fy": {
      const startYear = m >= 3 ? y - 1 : y - 2;
      const start = new Date(startYear, 3, 1);
      const end = new Date(startYear + 1, 2, 31);
      return { start: formatDateStr(start), end: formatDateStr(end) };
    }
    default:
      return { start: "", end: "" };
  }
}

/**
 * Calculates holding duration (total days and formatted years/months/days label like "4m 21d" or "1y 2m").
 */
export function formatHoldingDuration(
  startDateStr: string | null | undefined,
  endDateStr?: string
): { days: number; label: string } | null {
  if (!startDateStr) return null;
  const start = parseToLocalMidnight(startDateStr);
  if (isNaN(start.getTime()) || start.getTime() === 0) return null;

  const end = endDateStr ? parseToLocalMidnight(endDateStr) : new Date();
  const diffTime = end.getTime() - start.getTime();
  if (diffTime < 0) return { days: 0, label: "0d" };

  const totalDays = Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24)));

  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();
  let days = end.getDate() - start.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(
      end.getFullYear(),
      end.getMonth(),
      0
    ).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts: string[] = [];
  if (years > 0) parts.push(`${years}y`);
  if (months > 0) parts.push(`${months}m`);
  if (days > 0 || parts.length === 0) parts.push(`${days}d`);

  return {
    days: totalDays,
    label: parts.join(" "),
  };
}

/**
 * Returns the YYYY-MM-DD date string strictly in Indian Standard Time (Asia/Kolkata).
 * Immune to server/browser runtime timezone discrepancies.
 */
export function getIstDateKey(
  dateInput: Date | string | number = new Date()
): string {
  const d = typeof dateInput === "object" ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Checks whether cached data is fresh based strictly on the calendar date in Asia/Kolkata (IST).
 * Returns true ONLY if the timestamp was fetched on the current IST calendar day.
 * Eliminates 24-hour elapsed time checks so day-rollover immediately triggers on the next day.
 */
export function isCacheFresh(
  lastFetchedAtIso: string | null | undefined
): boolean {
  if (!lastFetchedAtIso) return false;
  const fetchedDateKey = getIstDateKey(lastFetchedAtIso);
  if (!fetchedDateKey) return false;

  const todayDateKey = getIstDateKey(new Date());
  return fetchedDateKey === todayDateKey;
}

export function parseDateToMidnightMs(dateStr: string): number {
  if (!dateStr) return NaN;
  const clean = dateStr.trim();
  const parts = clean.split("-");
  if (parts.length === 3) {
    if (parts[0].length === 2 && parts[2].length === 4) {
      // DD-MM-YYYY
      return new Date(
        Number(parts[2]),
        Number(parts[1]) - 1,
        Number(parts[0])
      ).getTime();
    } else if (parts[0].length === 4) {
      // YYYY-MM-DD
      return parseToLocalMidnight(clean).getTime();
    }
  }
  return parseToLocalMidnight(clean).getTime();
}
