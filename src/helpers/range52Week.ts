import { parseDateToMidnightMs } from "@/utils/dates";
import { formatDateDDMMYYYY } from "@/utils/formatters";
import type { Range52WeekMetrics } from "@/types/fund-details";

const DAYS_IN_52_WEEKS = 364;

/**
 * Calculates 52-week High/Low range, percentiles, and momentum metrics.
 * Pure in-memory calculation safe for both Server and Client components.
 */
export function calculate52WeekRange(
  history: Array<{ date: string; nav: number | string }>,
  currentPriceInput?: number,
  asOfDateStr?: string
): Range52WeekMetrics | null {
  if (!history || history.length === 0) return null;

  const refMs = asOfDateStr ? parseDateToMidnightMs(asOfDateStr) : Date.now();
  const validRefMs = isNaN(refMs) ? Date.now() : refMs;
  const cutoffMs = validRefMs - DAYS_IN_52_WEEKS * 24 * 60 * 60 * 1000;

  let minPoint = { nav: Infinity, date: "" };
  let maxPoint = { nav: -Infinity, date: "" };
  let fallbackMin = { nav: Infinity, date: "" };
  let fallbackMax = { nav: -Infinity, date: "" };
  let latestPoint = { nav: 0, date: "" };

  for (const pt of history) {
    const val =
      typeof pt.nav === "number" ? pt.nav : parseFloat(String(pt.nav));
    if (isNaN(val) || val <= 0) continue;

    const ptMs = parseDateToMidnightMs(pt.date);
    if (isNaN(ptMs)) continue;

    if (val < fallbackMin.nav) fallbackMin = { nav: val, date: pt.date };
    if (val > fallbackMax.nav) fallbackMax = { nav: val, date: pt.date };
    latestPoint = { nav: val, date: pt.date };

    if (ptMs >= cutoffMs && ptMs <= validRefMs + 86400000) {
      if (val < minPoint.nav) minPoint = { nav: val, date: pt.date };
      if (val > maxPoint.nav) maxPoint = { nav: val, date: pt.date };
    }
  }

  const low52 = minPoint.nav !== Infinity ? minPoint.nav : fallbackMin.nav;
  const low52Date =
    minPoint.nav !== Infinity ? minPoint.date : fallbackMin.date;
  const high52 = maxPoint.nav !== -Infinity ? maxPoint.nav : fallbackMax.nav;
  const high52Date =
    maxPoint.nav !== -Infinity ? maxPoint.date : fallbackMax.date;

  if (low52 <= 0 || high52 <= 0 || low52 === Infinity || high52 === -Infinity) {
    return null;
  }

  const currentPrice =
    currentPriceInput && currentPriceInput > 0
      ? currentPriceInput
      : latestPoint.nav > 0
        ? latestPoint.nav
        : high52;

  return build52WeekRangeFromValues(
    low52,
    low52Date,
    high52,
    high52Date,
    currentPrice
  );
}

/**
 * Builds 52-week High/Low metrics directly from precomputed High/Low values
 * (e.g., from PostgreSQL Materialized Views) without scanning daily history.
 */
function build52WeekRangeFromValues(
  low52: number,
  low52Date: string,
  high52: number,
  high52Date: string,
  currentPrice: number
): Range52WeekMetrics | null {
  if (low52 <= 0 || high52 <= 0 || currentPrice <= 0) {
    return null;
  }

  let pricePct = 50;
  if (high52 > low52) {
    pricePct = Math.min(
      100,
      Math.max(0, ((currentPrice - low52) / (high52 - low52)) * 100)
    );
  }

  const gainFromLowPct = low52 > 0 ? ((currentPrice - low52) / low52) * 100 : 0;
  const drawdownFromHighPct =
    high52 > 0 ? ((currentPrice - high52) / high52) * 100 : 0;
  const spreadPct = low52 > 0 ? ((high52 - low52) / low52) * 100 : 0;

  let statusLabel: Range52WeekMetrics["statusLabel"] = "UPPER_MID";
  if (pricePct <= 20) {
    statusLabel = "NEAR_LOW";
  } else if (pricePct <= 50) {
    statusLabel = "LOWER_MID";
  } else if (pricePct <= 80) {
    statusLabel = "UPPER_MID";
  } else {
    statusLabel = "NEAR_HIGH";
  }

  return {
    low52: Math.round(low52 * 100) / 100,
    low52Date,
    low52DateFormatted: formatDateDDMMYYYY(low52Date),
    high52: Math.round(high52 * 100) / 100,
    high52Date,
    high52DateFormatted: formatDateDDMMYYYY(high52Date),
    currentPrice: Math.round(currentPrice * 100) / 100,
    pricePct: Math.round(pricePct * 10) / 10,
    gainFromLowPct: Math.round(gainFromLowPct * 100) / 100,
    drawdownFromHighPct: Math.round(drawdownFromHighPct * 100) / 100,
    spreadPct: Math.round(spreadPct * 100) / 100,
    statusLabel,
  };
}
