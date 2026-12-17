import type { SchemeItem, SortKey } from "@/types/insights";
import type { SchemeRankingsMapItem } from "@/types/fund-details";
import type { SortOrder } from "@/types/tableSort";
import { matchCategoryFilter } from "@/helpers/holdingsCategory";

export const SCHEME_COLUMNS: Array<{ key: SortKey; label: string }> = [
  { key: "scheme", label: "Fund" },
  { key: "category", label: "Category" },
  { key: "invested", label: "Invested" },
  { key: "current", label: "Current" },
  { key: "gain", label: "Gain" },
  { key: "absReturn", label: "Abs %" },
  { key: "avgCagr", label: "CAGR %" },
  { key: "avgXirr", label: "XIRR %" },
  { key: "memberCount", label: "Members" },
];

/**
 * Filters mutual funds by search keyword, fund type (All/MF/SIF), category filters, and active/inactive status.
 */
export function filterSchemes(
  schemes: SchemeItem[],
  searchVal: string,
  typeFilter: string,
  categoryFilters: string[],
  statusFilter: string = "all"
): SchemeItem[] {
  const searchLower = searchVal.trim().toLowerCase();
  const normalizedStatus = statusFilter.toLowerCase();

  return schemes.filter((s) => {
    // 1. Search Query Filter
    const matchSearch =
      !searchLower ||
      s.scheme.toLowerCase().includes(searchLower) ||
      s.category.toLowerCase().includes(searchLower);

    // 2. Type Filter (All / MF / SIF)
    const schemeLower = s.scheme.toLowerCase();
    const catLower = s.category.toLowerCase();
    const isSif =
      schemeLower.includes("sif") ||
      catLower.includes("sif") ||
      catLower.includes("long-short") ||
      catLower.includes("long short") ||
      schemeLower.includes("long-short") ||
      schemeLower.includes("long short");

    let matchType = true;
    if (typeFilter === "MF") {
      matchType = !isSif;
    } else if (typeFilter === "SIF") {
      matchType = isSif;
    }

    // 3. Status Filter (All / Active / Inactive)
    const isZeroBalance = (s.current ?? 0) <= 0.0001;
    let matchStatus = true;
    if (normalizedStatus === "active") {
      matchStatus = !isZeroBalance;
    } else if (
      normalizedStatus === "inactive" ||
      normalizedStatus === "not_active"
    ) {
      matchStatus = isZeroBalance;
    }

    // 4. Category Filter
    const matchCategory = matchCategoryFilter(s.category, categoryFilters);

    return matchSearch && matchType && matchStatus && matchCategory;
  });
}

/**
 * Computes baseline rank for each scheme based on descending sort of the active sort key.
 */
export function calculateSchemeRanks(
  filteredSchemes: SchemeItem[],
  sortKey: SortKey
): Map<string, number> {
  const descSorted = [...filteredSchemes].sort((a, b) => {
    const valA = a[sortKey];
    const valB = b[sortKey];
    if (typeof valA === "number" && typeof valB === "number") {
      return valB - valA;
    }
    if (typeof valA === "string" && typeof valB === "string") {
      return valA.localeCompare(valB);
    }
    return 0;
  });

  const map = new Map<string, number>();
  descSorted.forEach((item, index) => {
    map.set(item.scheme, index + 1);
  });
  return map;
}

/**
 * Sorts filtered schemes based on active sort key and direction.
 */
export function sortSchemes(
  filteredSchemes: SchemeItem[],
  sortKey: SortKey,
  sortDir: SortOrder
): SchemeItem[] {
  return [...filteredSchemes].sort((a, b) => {
    const valA = a[sortKey];
    const valB = b[sortKey];
    if (sortDir === "asc") {
      if (typeof valA === "number" && typeof valB === "number")
        return valA - valB;
      if (typeof valA === "string" && typeof valB === "string")
        return valA.localeCompare(valB);
      return 0;
    } else {
      if (typeof valA === "number" && typeof valB === "number")
        return valB - valA;
      if (typeof valA === "string" && typeof valB === "string")
        return valB.localeCompare(valA);
      return 0;
    }
  });
}

/**
 * Computes the row background and border highlight classes based on fund status.
 */
export function getFundRowBgClass(
  isZeroValue: boolean,
  isBelowNifty: boolean
): string {
  if (isZeroValue) {
    return "bg-slate-950/40 text-slate-400 opacity-65 hover:opacity-100 hover:bg-slate-900/60 border-l-2 border-l-slate-700";
  }
  if (isBelowNifty) {
    return "bg-rose-500/10 hover:bg-rose-500/20 border-l-2 border-l-rose-500/80";
  }
  return "hover:bg-slate-700/20";
}

/**
 * Computes category rank pill styling, rank label, and hover tooltip.
 */
export function getCategoryRankPill(
  rankInfo: SchemeRankingsMapItem | null | undefined,
  schemeCategory: string
): {
  rankPillClass: string;
  rankText: string;
  tooltipText: string;
} | null {
  if (!rankInfo?.primaryRank) return null;

  const rankPillClass =
    rankInfo.primaryRank.rank === 1
      ? "bg-amber-950/80 text-amber-300 border-amber-500/50 shadow-sm shadow-amber-500/10"
      : rankInfo.primaryRank.rank <= 5
        ? "bg-emerald-950/80 text-emerald-300 border-emerald-500/40"
        : rankInfo.primaryRank.rank <= 15
          ? "bg-sky-950/70 text-sky-300 border-sky-500/30"
          : "bg-slate-850/90 text-slate-300 border-slate-700/60";

  const rankText =
    rankInfo.primaryRank.rank === 1
      ? `#1 (${rankInfo.primaryRank.horizon})`
      : rankInfo.primaryRank.rank <= 5
        ? `#${rankInfo.primaryRank.rank} (${rankInfo.primaryRank.horizon})`
        : `Rank #${rankInfo.primaryRank.rank} (${rankInfo.primaryRank.horizon})`;

  const tooltipText = `Category: ${rankInfo.categoryName || schemeCategory}\n${Object.entries(
    rankInfo.allRanks
  )
    .filter(([, r]) => r && r !== "--")
    .map(([hz, r]) => `${hz}: #${r}`)
    .join(" • ")}`;

  return { rankPillClass, rankText, tooltipText };
}
