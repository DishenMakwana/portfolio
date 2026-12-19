import { toDateKey, normalizeToDateKey } from "@/utils/dates";
import { getFinancialYearStart } from "@/helpers/financial-year";
import type {
  JourneyChartPoint,
  JourneyLedgerMetrics,
  JourneyTimeframeFilter,
  InvestmentJourneyData,
  JourneyLedgerCardItem,
  JourneyLedgerSummary,
  SchemeNavPoint,
  JourneyReportItem,
} from "@/types/journey";
import type { HoldingDetails } from "@/types/portfolio";
import type { RawTransactionWithMeta } from "@/types/transactions";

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

function getTimeframeDateRange(
  filter: JourneyTimeframeFilter,
  customRange?: { start?: string; end?: string },
  latestDateStr?: string
): { startDate: string; endDate: string } {
  const todayStr = toDateKey(new Date());
  const referenceDate = latestDateStr ? new Date(latestDateStr) : new Date();
  const endDate = toDateKey(referenceDate);

  if (filter === "custom" && customRange?.start && customRange?.end) {
    return {
      startDate: normalizeToDateKey(customRange.start),
      endDate: normalizeToDateKey(customRange.end),
    };
  }

  if (filter === "this_month") {
    const start = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      1
    );
    return {
      startDate: toDateKey(start),
      endDate,
    };
  }

  if (filter === "1m") {
    const start = new Date(referenceDate);
    start.setDate(start.getDate() - 30);
    return {
      startDate: toDateKey(start),
      endDate,
    };
  }

  if (filter === "3m") {
    const start = new Date(referenceDate);
    start.setDate(start.getDate() - 90);
    return {
      startDate: toDateKey(start),
      endDate,
    };
  }

  if (filter === "6m") {
    const start = new Date(referenceDate);
    start.setDate(start.getDate() - 180);
    return {
      startDate: toDateKey(start),
      endDate,
    };
  }

  if (filter === "1y") {
    const start = new Date(referenceDate);
    start.setFullYear(start.getFullYear() - 1);
    return {
      startDate: toDateKey(start),
      endDate,
    };
  }

  if (filter === "current_fy") {
    const startDate = getFinancialYearStart(endDate);
    return {
      startDate,
      endDate,
    };
  }

  if (filter === "last_fy") {
    const currentFyStartYear = Number(
      getFinancialYearStart(endDate).slice(0, 4)
    );
    const lastFyStartYear = currentFyStartYear - 1;
    return {
      startDate: `${lastFyStartYear}-04-01`,
      endDate: `${currentFyStartYear}-03-31`,
    };
  }

  if (filter === "inception") {
    return {
      startDate: "2017-04-05",
      endDate: todayStr,
    };
  }

  // Fallback to 1 year
  const defaultStart = new Date(referenceDate);
  defaultStart.setFullYear(defaultStart.getFullYear() - 1);
  return {
    startDate: toDateKey(defaultStart),
    endDate,
  };
}

function computeJourneyLedger(
  transactions: RawTransactionWithMeta[],
  startBalance: number,
  endBalance: number,
  startDate: string,
  endDate: string
): JourneyLedgerMetrics {
  let investmentA = 0;
  let switchInB = 0;
  let switchOutC = 0;
  let redemptionD = 0;
  let divPayoutE = 0;

  for (const t of transactions) {
    if (!t.date || t.date < startDate || t.date > endDate) continue;
    const tt = (t.transactionType || "").toLowerCase().trim();
    const type = (t.type || "").toUpperCase().trim();
    const amount = Number(t.amount) || 0;

    if (
      tt.includes("div") ||
      tt.includes("dividend") ||
      tt.includes("payout") ||
      tt.includes("interest")
    ) {
      divPayoutE += amount;
    } else if (
      tt.includes("switch in") ||
      tt.includes("systematic transfer in") ||
      (type === "BUY" && (tt.includes("switch") || tt.includes("transfer")))
    ) {
      switchInB += amount;
    } else if (
      tt.includes("switch out") ||
      tt.includes("systematic transfer out") ||
      (type === "SELL" && (tt.includes("switch") || tt.includes("transfer")))
    ) {
      switchOutC += amount;
    } else if (
      tt === "sip" ||
      tt === "purchase" ||
      (type === "BUY" &&
        !tt.includes("switch") &&
        !tt.includes("transfer") &&
        !tt.includes("stp"))
    ) {
      investmentA += amount;
    } else if (
      tt === "sell" ||
      tt === "redemption" ||
      (type === "SELL" &&
        !tt.includes("switch") &&
        !tt.includes("transfer") &&
        !tt.includes("stp"))
    ) {
      redemptionD += amount;
    }
  }

  const ob = Math.round(startBalance * 100) / 100;
  const a = Math.round(investmentA * 100) / 100;
  const b = Math.round(switchInB * 100) / 100;
  const c = Math.round(switchOutC * 100) / 100;
  const d = Math.round(redemptionD * 100) / 100;
  const e = Math.round(divPayoutE * 100) / 100;
  const f = Math.round(endBalance * 100) / 100;

  // Formula matching reference image:
  // Period Gain [G] = F - OB - A - B + C + D + E
  const g = Math.round((f - ob - a - b + c + d + e) * 100) / 100;

  // Net Investment [H] = A + B - C - D - E
  const h = Math.round((a + b - c - d - e) * 100) / 100;

  // Calculate percentage gain
  const denominator = ob > 0 ? ob : h > 0 ? h : 0;
  const gainPct =
    denominator > 0 ? Math.round((g / denominator) * 10000) / 100 : 0;

  return {
    ob,
    a,
    b,
    c,
    d,
    e,
    f,
    g,
    h,
    gainPct,
  };
}

export function buildJourneyLedgerCardItems(
  ledger: JourneyLedgerMetrics
): JourneyLedgerCardItem[] {
  return [
    {
      id: "ob",
      tag: "OB",
      title: "Opening Balance",
      value: ledger.ob,
      badgeBg: "bg-amber-500/10 border-amber-500/20 text-amber-400",
      badgeText: "OB",
      isHighlight: false,
    },
    {
      id: "a",
      tag: "A",
      title: "Investment",
      value: ledger.a,
      badgeBg: "bg-sky-500/10 border-sky-500/20 text-sky-400",
      badgeText: "A",
      isHighlight: false,
    },
    {
      id: "b",
      tag: "B",
      title: "Switch In",
      value: ledger.b,
      badgeBg: "bg-teal-500/10 border-teal-500/20 text-teal-400",
      badgeText: "B",
      isHighlight: false,
    },
    {
      id: "c",
      tag: "C",
      title: "Switch Out",
      value: ledger.c,
      badgeBg: "bg-violet-500/10 border-violet-500/20 text-violet-400",
      badgeText: "C",
      isHighlight: false,
    },
    {
      id: "d",
      tag: "D",
      title: "Redemption",
      value: ledger.d,
      badgeBg: "bg-rose-500/10 border-rose-500/20 text-rose-400",
      badgeText: "D",
      isHighlight: false,
    },
    {
      id: "e",
      tag: "E",
      title: "Div Payout / FD Interest",
      value: ledger.e,
      badgeBg: "bg-indigo-500/10 border-indigo-500/20 text-indigo-400",
      badgeText: "E",
      isHighlight: false,
    },
    {
      id: "f",
      tag: "F",
      title: "Current Value",
      value: ledger.f,
      badgeBg: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
      badgeText: "F",
      isHighlight: true,
      highlightType: "positive",
    },
    {
      id: "g",
      tag: "G",
      title: "Period Gain",
      formula: "F - OB - A - B + C + D + E",
      value: ledger.g,
      badgeBg:
        ledger.g >= 0
          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
          : "bg-rose-500/10 border-rose-500/20 text-rose-400",
      badgeText: "G",
      isHighlight: true,
      highlightType: ledger.g >= 0 ? "positive" : "negative",
      percentage: ledger.gainPct,
    },
    {
      id: "h",
      tag: "H",
      title: "Net Investment",
      formula: "A + B - C - D - E",
      value: ledger.h,
      badgeBg: "bg-cyan-500/10 border-cyan-500/20 text-cyan-400",
      badgeText: "H",
      isHighlight: true,
      highlightType: "neutral",
    },
  ];
}

export function computeJourneyLedgerSummary(
  ledger: JourneyLedgerMetrics
): JourneyLedgerSummary {
  const totalInflows = Math.round((ledger.a + ledger.b + ledger.e) * 100) / 100;
  const totalOutflows = Math.round((ledger.c + ledger.d) * 100) / 100;

  return {
    openingBalance: ledger.ob,
    totalInflows,
    totalOutflows,
    netInvestment: ledger.h,
    marketGain: ledger.g,
    marketGainPct: ledger.gainPct,
    closingBalance: ledger.f,
    inflowItems: [
      {
        label: "Direct Purchases & SIPs",
        description: "Fresh capital injected from bank accounts",
        code: "A",
        value: ledger.a,
      },
      {
        label: "Switch-In Transfers",
        description: "Units transferred into schemes from other funds",
        code: "B",
        value: ledger.b,
      },
      {
        label: "Dividend Payouts & Interest",
        description: "Cash payouts and interest credited",
        code: "E",
        value: ledger.e,
      },
    ],
    outflowItems: [
      {
        label: "Redemptions & Withdrawals",
        description: "Cash withdrawn from portfolio to bank",
        code: "D",
        value: ledger.d,
      },
      {
        label: "Switch-Out Transfers",
        description: "Units transferred out of schemes to other funds",
        code: "C",
        value: ledger.c,
      },
    ],
  };
}

function formatChartDisplayDate(
  isoDate: string,
  daySpan?: number,
  isEndPoint?: boolean
): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length < 2) return isoDate;
  const [year, month, day] = parts;
  const mIndex = Number(month) - 1;
  const mName = MONTH_NAMES[mIndex] || month;
  const shortYear = year ? year.slice(-2) : "";

  if (daySpan !== undefined && daySpan <= 90 && day) {
    return `${Number(day)} ${mName}`;
  }
  if (isEndPoint && day && day !== "01") {
    return `${Number(day)} ${mName} ${shortYear}`.trim();
  }
  return `${mName} ${shortYear}`.trim();
}

function getNavOnOrBefore(
  schemeCode: string,
  targetDate: string,
  navMap: Map<string, SchemeNavPoint[]>
): number | null {
  const list = navMap.get(schemeCode);
  if (!list || list.length === 0) return null;
  let low = 0;
  let high = list.length - 1;
  let best = -1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (list[mid].date <= targetDate) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return best !== -1 ? list[best].nav : null;
}

function computeValuationAtDate(
  targetDate: string,
  sortedTxs: RawTransactionWithMeta[],
  schemeCodeMap: Map<number, string>,
  navMap: Map<string, SchemeNavPoint[]>
): { netInvested: number; marketValue: number } {
  let netInvested = 0;
  const unitsMap = new Map<number, number>();
  const lastTxNavMap = new Map<number, number>();

  for (const t of sortedTxs) {
    if (t.date > targetDate) break;
    const amount = Number(t.amount) || 0;
    const units = Number(t.units) || 0;
    const tt = (t.transactionType || "").toLowerCase().trim();
    const type = (t.type || "").toUpperCase().trim();
    const nav = Number(t.nav) || 0;

    if (
      tt.includes("div") ||
      tt.includes("dividend") ||
      tt.includes("payout") ||
      tt.includes("interest")
    ) {
      netInvested -= amount;
    } else if (
      tt.includes("switch in") ||
      tt.includes("systematic transfer in") ||
      (type === "BUY" && (tt.includes("switch") || tt.includes("transfer")))
    ) {
      netInvested += amount;
    } else if (
      tt.includes("switch out") ||
      tt.includes("systematic transfer out") ||
      (type === "SELL" && (tt.includes("switch") || tt.includes("transfer")))
    ) {
      netInvested -= amount;
    } else if (
      tt === "sip" ||
      tt === "purchase" ||
      (type === "BUY" &&
        !tt.includes("switch") &&
        !tt.includes("transfer") &&
        !tt.includes("stp"))
    ) {
      netInvested += amount;
    } else if (
      tt === "sell" ||
      tt === "redemption" ||
      (type === "SELL" &&
        !tt.includes("switch") &&
        !tt.includes("transfer") &&
        !tt.includes("stp"))
    ) {
      netInvested -= amount;
    }

    if (t.schemeId) {
      const curUnits = unitsMap.get(t.schemeId) || 0;
      if (nav > 0) lastTxNavMap.set(t.schemeId, nav);
      if (
        type === "BUY" ||
        tt.includes("buy") ||
        tt.includes("purchase") ||
        tt.includes("sip") ||
        tt.includes("switch in") ||
        tt.includes("reinvest")
      ) {
        unitsMap.set(t.schemeId, curUnits + units);
      } else if (
        type === "SELL" ||
        tt.includes("sell") ||
        tt.includes("redemption") ||
        tt.includes("switch out")
      ) {
        unitsMap.set(t.schemeId, Math.max(0, curUnits - units));
      }
    }
  }

  let marketValue = 0;
  for (const [schemeId, units] of unitsMap.entries()) {
    if (units <= 0.0001) continue;
    const code = schemeCodeMap.get(schemeId);
    let nav: number | null = null;
    if (code) {
      nav = getNavOnOrBefore(code, targetDate, navMap);
    }
    const finalNav =
      nav !== null && nav > 0 ? nav : lastTxNavMap.get(schemeId) || 0;
    marketValue += units * finalNav;
  }

  return {
    netInvested: Math.max(0, Math.round(netInvested * 100) / 100),
    marketValue: Math.max(0, Math.round(marketValue * 100) / 100),
  };
}

function generateTimelineSampleDates(
  startDate: string,
  endDate: string,
  filter: JourneyTimeframeFilter
): string[] {
  const dates: string[] = [startDate];
  const startObj = new Date(startDate);
  const endObj = new Date(endDate);
  const daySpan = Math.max(
    1,
    Math.round((endObj.getTime() - startObj.getTime()) / (1000 * 60 * 60 * 24))
  );

  if (
    filter === "inception" ||
    filter === "last_fy" ||
    filter === "current_fy" ||
    filter === "1y" ||
    daySpan > 180
  ) {
    // Monthly points anchored to the 1st of each month (e.g. 2017-05-01, 2017-06-01, etc.)
    const cur = new Date(startObj);
    cur.setMonth(cur.getMonth() + 1);
    cur.setDate(1);

    while (toDateKey(cur) < endDate) {
      dates.push(toDateKey(cur));
      cur.setMonth(cur.getMonth() + 1);
    }
  } else if (daySpan > 30) {
    const stepDays = daySpan > 90 ? 7 : 3;
    const cur = new Date(startObj);
    cur.setDate(cur.getDate() + stepDays);
    while (toDateKey(cur) < endDate) {
      dates.push(toDateKey(cur));
      cur.setDate(cur.getDate() + stepDays);
    }
  } else {
    const cur = new Date(startObj);
    cur.setDate(cur.getDate() + 1);
    while (toDateKey(cur) < endDate) {
      dates.push(toDateKey(cur));
      cur.setDate(cur.getDate() + 1);
    }
  }

  if (!dates.includes(endDate)) {
    dates.push(endDate);
  }

  return dates;
}

export function buildJourneyTimelineData(
  transactions: RawTransactionWithMeta[],
  reportsList: JourneyReportItem[],
  latestHoldings: HoldingDetails[],
  schemeCodeMap: Map<number, string>,
  navMap: Map<string, SchemeNavPoint[]>,
  filter: JourneyTimeframeFilter = "current_fy",
  customRange?: { start?: string; end?: string }
): InvestmentJourneyData {
  const sortedReports = [...reportsList].sort((a, b) =>
    a.asOfDate.localeCompare(b.asOfDate)
  );
  const latestReport = sortedReports[sortedReports.length - 1];
  const latestReportDate = latestReport?.asOfDate || toDateKey(new Date());

  const sortedTxs = [...transactions].sort((a, b) =>
    (a.date || "").localeCompare(b.date || "")
  );
  const minDate = "2017-04-05";
  const maxDate = toDateKey(new Date());

  const { startDate, endDate } = getTimeframeDateRange(
    filter,
    customRange,
    latestReportDate
  );

  // Latest portfolio value from official holdings
  const latestPortfolioValue = latestHoldings.reduce(
    (sum, h) => sum + (h.currentValue || 0),
    0
  );

  // Compute exact opening balance at startDate
  const openingBalance =
    filter === "inception"
      ? 0
      : computeValuationAtDate(startDate, sortedTxs, schemeCodeMap, navMap)
          .marketValue;

  // Compute closing balance at endDate
  const closingBalance =
    latestHoldings.length > 0 && endDate === latestReportDate
      ? Math.round(latestPortfolioValue * 100) / 100
      : computeValuationAtDate(endDate, sortedTxs, schemeCodeMap, navMap)
          .marketValue;

  // Full 9-field ledger breakdown
  const ledger = computeJourneyLedger(
    sortedTxs,
    openingBalance,
    closingBalance,
    startDate,
    endDate
  );

  // Generate sample points anchored to 1st of month
  const sampleDates = generateTimelineSampleDates(startDate, endDate, filter);

  // Build points using high-performance running ledger
  let txIdx = 0;
  let runningNetInvested = 0;
  const runningUnits = new Map<number, number>();
  const schemeLastTxNav = new Map<number, number>();
  const points: JourneyChartPoint[] = [];

  const daySpan = Math.max(
    1,
    Math.round(
      (new Date(endDate).getTime() - new Date(startDate).getTime()) /
        (1000 * 60 * 60 * 24)
    )
  );

  for (const sDate of sampleDates) {
    while (txIdx < sortedTxs.length && sortedTxs[txIdx].date <= sDate) {
      const t = sortedTxs[txIdx];
      const amount = Number(t.amount) || 0;
      const units = Number(t.units) || 0;
      const tt = (t.transactionType || "").toLowerCase().trim();
      const type = (t.type || "").toUpperCase().trim();
      const nav = Number(t.nav) || 0;

      if (
        tt.includes("div") ||
        tt.includes("dividend") ||
        tt.includes("payout") ||
        tt.includes("interest")
      ) {
        runningNetInvested -= amount;
      } else if (
        tt.includes("switch in") ||
        tt.includes("systematic transfer in") ||
        (type === "BUY" && (tt.includes("switch") || tt.includes("transfer")))
      ) {
        runningNetInvested += amount;
      } else if (
        tt.includes("switch out") ||
        tt.includes("systematic transfer out") ||
        (type === "SELL" && (tt.includes("switch") || tt.includes("transfer")))
      ) {
        runningNetInvested -= amount;
      } else if (
        tt === "sip" ||
        tt === "purchase" ||
        (type === "BUY" &&
          !tt.includes("switch") &&
          !tt.includes("transfer") &&
          !tt.includes("stp"))
      ) {
        runningNetInvested += amount;
      } else if (
        tt === "sell" ||
        tt === "redemption" ||
        (type === "SELL" &&
          !tt.includes("switch") &&
          !tt.includes("transfer") &&
          !tt.includes("stp"))
      ) {
        runningNetInvested -= amount;
      }

      if (t.schemeId) {
        const u = runningUnits.get(t.schemeId) || 0;
        if (nav > 0) schemeLastTxNav.set(t.schemeId, nav);
        if (
          type === "BUY" ||
          tt.includes("buy") ||
          tt.includes("purchase") ||
          tt.includes("sip") ||
          tt.includes("switch in") ||
          tt.includes("reinvest")
        ) {
          runningUnits.set(t.schemeId, u + units);
        } else if (
          type === "SELL" ||
          tt.includes("sell") ||
          tt.includes("redemption") ||
          tt.includes("switch out")
        ) {
          runningUnits.set(t.schemeId, Math.max(0, u - units));
        }
      }
      txIdx++;
    }

    let marketVal = 0;
    if (sDate === endDate && closingBalance > 0) {
      marketVal = closingBalance;
    } else {
      for (const [schemeId, units] of runningUnits.entries()) {
        if (units <= 0.0001) continue;
        const code = schemeCodeMap.get(schemeId);
        let nav: number | null = null;
        if (code) nav = getNavOnOrBefore(code, sDate, navMap);
        const finalNav =
          nav !== null && nav > 0 ? nav : schemeLastTxNav.get(schemeId) || 0;
        marketVal += units * finalNav;
      }
    }

    const isEnd = sDate === endDate;
    points.push({
      date: sDate,
      displayDate: formatChartDisplayDate(sDate, daySpan, isEnd),
      marketValue: Math.round(Math.max(0, marketVal) * 100) / 100,
      netInvestment: Math.round(Math.max(0, runningNetInvested) * 100) / 100,
    });
  }

  return {
    points,
    ledger,
    startDate,
    endDate,
    activeFilter: filter,
    minDate,
    maxDate,
    allTransactionsCount: transactions.length,
  };
}
