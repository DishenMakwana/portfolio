import type { DepositStatus, MonthMeta } from "@/types/bankDeposit";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MONTH_SHORT_NAMES = [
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

export function getCurrentFinancialYearAndMonth(): {
  financialYear: string;
  month: number;
} {
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const financialYear =
    curMonth >= 4
      ? `${curYear}-${String(curYear + 1).slice(-2)}`
      : `${curYear - 1}-${String(curYear).slice(-2)}`;
  return { financialYear, month: curMonth };
}

export function deriveFinancialYearAndMonth(dateStr: string): {
  financialYear: string;
  month: number;
} {
  const parts = dateStr.split("-");
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);

  if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
    return getCurrentFinancialYearAndMonth();
  }

  const financialYear =
    month >= 4
      ? `${year}-${String(year + 1).slice(-2)}`
      : `${year - 1}-${String(year).slice(-2)}`;

  return { financialYear, month };
}

function parseFinancialYearRange(fy: string): {
  startYear: number;
  endYear: number;
} {
  const parts = fy.split("-");
  const startYear = parseInt(parts[0], 10);
  if (isNaN(startYear)) {
    const currentYear = new Date().getFullYear();
    return { startYear: currentYear, endYear: currentYear + 1 };
  }

  const endYearSuffix = parts[1]
    ? parseInt(parts[1], 10)
    : (startYear + 1) % 100;
  const century = Math.floor(startYear / 100) * 100;
  const endYear = century + endYearSuffix;

  return { startYear, endYear };
}

export function getFinancialYearMonths(fy: string): MonthMeta[] {
  const { startYear, endYear } = parseFinancialYearRange(fy);

  const monthsOrder = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

  return monthsOrder.map((m) => {
    const year = m >= 4 ? startYear : endYear;
    return {
      month: m,
      label: `${MONTH_NAMES[m - 1]} ${year}`,
      shortLabel: `${MONTH_SHORT_NAMES[m - 1]} ${String(year).slice(-2)}`,
      year,
    };
  });
}

export function computeDepositStatus(
  deposited: number,
  limit: number
): {
  status: DepositStatus;
  utilizationPct: number;
  remainingLimit: number;
} {
  const remaining = limit - deposited;

  if (limit <= 0) {
    return {
      status: "NOT_CONFIGURED",
      utilizationPct: 0,
      remainingLimit: remaining,
    };
  }

  const pct = (deposited / limit) * 100;

  if (deposited > limit) {
    return {
      status: "EXCEEDED",
      utilizationPct: pct,
      remainingLimit: remaining,
    };
  }

  if (Math.abs(deposited - limit) < 0.01) {
    return {
      status: "REACHED",
      utilizationPct: 100,
      remainingLimit: 0,
    };
  }

  if (pct >= 80) {
    return {
      status: "NEAR_LIMIT",
      utilizationPct: pct,
      remainingLimit: remaining,
    };
  }

  return {
    status: "AVAILABLE",
    utilizationPct: pct,
    remainingLimit: remaining,
  };
}

export function getMonthlyStatusBadgeStyles(status: DepositStatus): {
  label: string;
  badgeClass: string;
  barColor: string;
} {
  switch (status) {
    case "AVAILABLE":
      return {
        label: "Month: Within Limit",
        badgeClass:
          "bg-emerald-500/15 text-emerald-400 border border-emerald-500/40",
        barColor: "bg-emerald-500",
      };
    case "NEAR_LIMIT":
      return {
        label: "Month: Near Limit",
        badgeClass: "bg-amber-500/15 text-amber-300 border border-amber-500/40",
        barColor: "bg-amber-500",
      };
    case "REACHED":
      return {
        label: "Month: On Limit",
        badgeClass: "bg-sky-500/15 text-sky-400 border border-sky-500/40",
        barColor: "bg-sky-500",
      };
    case "EXCEEDED":
      return {
        label: "Month: Over Limit",
        badgeClass: "bg-rose-500/15 text-rose-400 border border-rose-500/40",
        barColor: "bg-rose-500",
      };
    case "NOT_CONFIGURED":
    default:
      return {
        label: "Month: No Limit Set",
        badgeClass: "bg-slate-800 text-slate-400 border border-slate-700",
        barColor: "bg-slate-600",
      };
  }
}

export function getAnnualStatusBadgeStyles(
  status: DepositStatus,
  utilizationPct?: number
): {
  label: string;
  badgeClass: string;
  barColor: string;
} {
  switch (status) {
    case "EXCEEDED":
      return {
        label: "Yearly: Over Deposited",
        badgeClass: "bg-rose-500/15 text-rose-400 border border-rose-500/40",
        barColor: "bg-rose-500",
      };
    case "REACHED":
      return {
        label: "Yearly: Target Reached",
        badgeClass: "bg-sky-500/15 text-sky-400 border border-sky-500/40",
        barColor: "bg-sky-500",
      };
    case "NEAR_LIMIT":
      return {
        label: `Yearly: Near Target${utilizationPct ? ` (${utilizationPct.toFixed(0)}%)` : ""}`,
        badgeClass: "bg-amber-500/15 text-amber-300 border border-amber-500/40",
        barColor: "bg-amber-500",
      };
    case "AVAILABLE":
      return {
        label: `Yearly: Within Target${utilizationPct ? ` (${utilizationPct.toFixed(0)}%)` : ""}`,
        badgeClass:
          "bg-emerald-500/15 text-emerald-400 border border-emerald-500/40",
        barColor: "bg-emerald-500",
      };
    case "NOT_CONFIGURED":
    default:
      return {
        label: "Yearly: No Target Set",
        badgeClass: "bg-slate-800 text-slate-400 border border-slate-700",
        barColor: "bg-slate-600",
      };
  }
}

export function formatDepositInr(
  amount: number,
  options?: { showFraction?: boolean }
): string {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);

  const formatted = absAmount.toLocaleString("en-IN", {
    maximumFractionDigits: options?.showFraction ? 2 : 0,
    minimumFractionDigits: options?.showFraction ? 2 : 0,
  });

  return `${isNegative ? "-" : ""}₹${formatted}`;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length < 3) return dateStr;
  const day = parts[2];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const year = parts[0];
  const monthName = MONTH_SHORT_NAMES[monthIdx] || parts[1];
  return `${day} ${monthName} ${year}`;
}

export function formatMonthYear(month: number, financialYear: string): string {
  const monthIdx = month - 1;
  const monthName = MONTH_NAMES[monthIdx] || `Month ${month}`;
  const startYear = parseInt(financialYear.split("-")[0], 10);
  const calendarYear =
    !isNaN(startYear) && startYear > 0
      ? month >= 4
        ? startYear
        : startYear + 1
      : "";
  return calendarYear ? `${monthName} ${calendarYear}` : monthName;
}
