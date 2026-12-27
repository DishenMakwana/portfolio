import type {
  IpoRecordWithTrades,
  IpoFilterState,
  IpoSummaryKpis,
  IpoBrokerBreakdown,
  IpoMemberBreakdown,
  CreateIpoInput,
  IpoRollForwardCalculations,
  ExistingIpoComparisonItem,
  IpoHoldingStatus,
} from "@/types/ipo";

/**
 * Computes roll-forward calculations for an IPO record:
 * - Gross Sell Amount from individual sell execution trades
 * - Auto-derives Broker Charges from Gross Sell Total and Net Bank Credit
 * - Net Bank Credit, Net Profit, and ROI %
 */
export function computeIpoRollForward(
  item: CreateIpoInput
): IpoRollForwardCalculations {
  const issuePrice = item.issuePrice;
  const allottedQty = item.allottedQty;
  const totalInvested = Math.round(issuePrice * allottedQty * 100) / 100;

  const totalSoldQty = item.trades.reduce((sum, t) => sum + t.sellQty, 0);
  const grossSellAmount =
    Math.round(
      item.trades.reduce(
        (sum, t) => sum + (t.sellAmount || t.sellPrice * t.sellQty),
        0
      ) * 100
    ) / 100;

  const avgSellPrice =
    totalSoldQty > 0
      ? Math.round((grossSellAmount / totalSoldQty) * 100) / 100
      : issuePrice;

  // Auto-calculate broker charges based on Gross Sell Total and Net Bank Credit
  let brokerCharges = 0;
  let netBankCredit = 0;

  if (item.netBankCredit !== undefined && item.netBankCredit > 0) {
    netBankCredit = item.netBankCredit;
    brokerCharges =
      grossSellAmount >= netBankCredit
        ? Math.round((grossSellAmount - netBankCredit) * 100) / 100
        : Math.round(Math.abs(item.brokerCharges || 0) * 100) / 100;
  } else if (item.brokerCharges !== undefined && item.brokerCharges > 0) {
    brokerCharges = Math.round(Math.abs(item.brokerCharges) * 100) / 100;
    netBankCredit = Math.round((grossSellAmount - brokerCharges) * 100) / 100;
  } else {
    netBankCredit = grossSellAmount;
    brokerCharges = 0;
  }

  const netProfit = Math.round((netBankCredit - totalInvested) * 100) / 100;
  const returnPct =
    totalInvested > 0
      ? Math.round((netProfit / totalInvested) * 10000) / 100
      : 0;

  let status: IpoHoldingStatus = "SOLD";
  if (totalSoldQty === 0) status = "HOLDING";
  else if (totalSoldQty < allottedQty) status = "PARTIAL";

  return {
    totalInvested,
    totalSoldQty,
    grossSellAmount,
    avgSellPrice,
    brokerCharges,
    netBankCredit,
    netProfit,
    returnPct,
    status,
  };
}

export function formatIpoCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(amount);
}

export function formatIpoRoi(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || isNaN(pct)) return "0.00%";
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(2)}%`;
}

export function getBrokerBadgeTheme(broker: string): {
  bg: string;
  text: string;
  border: string;
  label: string;
} {
  const b = broker.toLowerCase().trim();
  if (b.includes("zerodha")) {
    return {
      bg: "bg-sky-500/10",
      text: "text-sky-400",
      border: "border-sky-500/20",
      label: "Zerodha",
    };
  }
  if (b.includes("msfl")) {
    return {
      bg: "bg-teal-500/10",
      text: "text-teal-400",
      border: "border-teal-500/20",
      label: "MSFL",
    };
  }
  return {
    bg: "bg-indigo-500/10",
    text: "text-indigo-400",
    border: "border-indigo-500/20",
    label: broker,
  };
}

const MEMBER_PALETTES = [
  {
    bg: "bg-purple-500/10",
    text: "text-purple-400",
    border: "border-purple-500/20",
  },
  {
    bg: "bg-rose-500/10",
    text: "text-rose-400",
    border: "border-rose-500/20",
  },
  {
    bg: "bg-emerald-500/10",
    text: "text-emerald-400",
    border: "border-emerald-500/20",
  },
  {
    bg: "bg-amber-500/10",
    text: "text-amber-400",
    border: "border-amber-500/20",
  },
  {
    bg: "bg-cyan-500/10",
    text: "text-cyan-400",
    border: "border-cyan-500/20",
  },
  {
    bg: "bg-indigo-500/10",
    text: "text-indigo-400",
    border: "border-indigo-500/20",
  },
  {
    bg: "bg-fuchsia-500/10",
    text: "text-fuchsia-400",
    border: "border-fuchsia-500/20",
  },
];

export function getMemberBadgeTheme(member: string): {
  bg: string;
  text: string;
  border: string;
  label: string;
} {
  const m = member.trim();
  if (!m) {
    return {
      bg: "bg-slate-500/10",
      text: "text-slate-300",
      border: "border-slate-500/20",
      label: "Unknown",
    };
  }

  // Pure deterministic string hash — zero hardcoded names
  let hash = 0;
  for (let i = 0; i < m.length; i++) {
    hash = (hash << 5) - hash + m.charCodeAt(i);
    hash |= 0;
  }
  const idx = Math.abs(hash) % MEMBER_PALETTES.length;
  return {
    ...MEMBER_PALETTES[idx],
    label: m,
  };
}

/**
 * Computes Indian Short Term Capital Gains (STCG) under Section 111A.
 * Standard rate: 20% on net short term capital gains.
 * Health & Education Cess: 4% on tax liability (effective rate 20.80%).
 */
export function calculateIpoStcgTax(netProfit: number): {
  taxableGain: number;
  baseTax: number;
  cess: number;
  totalTax: number;
  inHandProfit: number;
} {
  const taxableGain = Math.max(0, Math.round(netProfit * 100) / 100);
  const baseTax = Math.round(taxableGain * 0.2 * 100) / 100;
  const cess = Math.round(baseTax * 0.04 * 100) / 100;
  const totalTax = Math.round((baseTax + cess) * 100) / 100;
  const inHandProfit = Math.round((netProfit - totalTax) * 100) / 100;
  return {
    taxableGain,
    baseTax,
    cess,
    totalTax,
    inHandProfit,
  };
}

export function computeSummaryKpis(
  records: IpoRecordWithTrades[]
): IpoSummaryKpis {
  let totalInvested = 0;
  let totalGrossSell = 0;
  let totalBrokerCharges = 0;
  let totalNetBankCredit = 0;
  let totalNetProfit = 0;

  for (const r of records) {
    totalInvested += r.totalInvested;
    totalGrossSell += r.grossSellAmount;
    totalBrokerCharges += r.brokerCharges;
    totalNetBankCredit += r.netBankCredit;
    totalNetProfit += r.netProfit;
  }

  const totalAllotments = records.length;
  const overallRoiPct =
    totalInvested > 0 ? (totalNetProfit / totalInvested) * 100 : 0;

  // Proper Short Term Capital Gains (STCG) tax under Section 111A @ 20% + 4% Cess
  const tax = calculateIpoStcgTax(totalNetProfit);
  const taxableCapitalGains = tax.taxableGain;
  const estimatedStcgTax = tax.baseTax;
  const stcgCess = tax.cess;
  const totalTaxWithCess = tax.totalTax;
  const netInHandProfit = tax.inHandProfit;
  const postTaxRoiPct =
    totalInvested > 0 ? (netInHandProfit / totalInvested) * 100 : 0;

  return {
    totalAllotments,
    totalInvested,
    totalGrossSell,
    totalBrokerCharges,
    totalNetBankCredit,
    totalNetProfit,
    overallRoiPct,
    taxableCapitalGains,
    estimatedStcgTax,
    stcgCess,
    totalTaxWithCess,
    netInHandProfit,
    postTaxRoiPct,
  };
}

export function computeBrokerBreakdown(
  records: IpoRecordWithTrades[]
): IpoBrokerBreakdown[] {
  const map = new Map<
    string,
    { count: number; invested: number; credit: number; profit: number }
  >();

  for (const r of records) {
    const key = r.broker || "Other";
    const existing = map.get(key) || {
      count: 0,
      invested: 0,
      credit: 0,
      profit: 0,
    };
    existing.count += 1;
    existing.invested += r.totalInvested;
    existing.credit += r.netBankCredit;
    existing.profit += r.netProfit;
    map.set(key, existing);
  }

  return Array.from(map.entries()).map(([broker, data]) => ({
    broker,
    count: data.count,
    totalInvested: data.invested,
    totalNetCredit: data.credit,
    netProfit: data.profit,
    returnPct: data.invested > 0 ? (data.profit / data.invested) * 100 : 0,
  }));
}

export function computeMemberBreakdown(
  records: IpoRecordWithTrades[]
): IpoMemberBreakdown[] {
  const map = new Map<
    string,
    { count: number; invested: number; credit: number; profit: number }
  >();

  for (const r of records) {
    const key = r.memberName || "Other";
    const existing = map.get(key) || {
      count: 0,
      invested: 0,
      credit: 0,
      profit: 0,
    };
    existing.count += 1;
    existing.invested += r.totalInvested;
    existing.credit += r.netBankCredit;
    existing.profit += r.netProfit;
    map.set(key, existing);
  }

  return Array.from(map.entries()).map(([memberName, data]) => ({
    memberName,
    count: data.count,
    totalInvested: data.invested,
    totalNetCredit: data.credit,
    netProfit: data.profit,
    returnPct: data.invested > 0 ? (data.profit / data.invested) * 100 : 0,
  }));
}

export function filterAndSortIpoRecords(
  records: IpoRecordWithTrades[],
  filter: IpoFilterState
): IpoRecordWithTrades[] {
  let result = [...records];

  if (filter.broker && filter.broker !== "All") {
    result = result.filter(
      (r) => r.broker.toLowerCase() === filter.broker?.toLowerCase()
    );
  }

  if (filter.memberName && filter.memberName !== "All") {
    const targetMember = filter.memberName.trim().toLowerCase();
    result = result.filter((r) => {
      const current = (r.memberName || "").trim().toLowerCase();
      if (!current) return false;
      if (current === targetMember) return true;
      const currentWords = current.split(/\s+/);
      const targetWords = targetMember.split(/\s+/);
      return (
        currentWords.some((w) => targetWords.includes(w)) ||
        current.includes(targetMember) ||
        targetMember.includes(current)
      );
    });
  }

  if (filter.search && filter.search.trim().length > 0) {
    const q = filter.search.trim().toLowerCase();
    result = result.filter(
      (r) =>
        r.ipoName.toLowerCase().includes(q) ||
        (r.symbol && r.symbol.toLowerCase().includes(q)) ||
        r.broker.toLowerCase().includes(q) ||
        r.memberName.toLowerCase().includes(q)
    );
  }

  const sortBy = filter.sortBy || "profit";
  const order = filter.sortOrder || "desc";

  result.sort((a, b) => {
    let diff = 0;
    if (sortBy === "name") {
      diff = a.ipoName.localeCompare(b.ipoName);
    } else if (sortBy === "invested") {
      diff = a.totalInvested - b.totalInvested;
    } else if (sortBy === "profit") {
      diff = a.netProfit - b.netProfit;
    } else if (sortBy === "returnPct") {
      diff = a.returnPct - b.returnPct;
    } else {
      // allotmentDate fallback
      const dateA = a.allotmentDate || a.createdAt?.toISOString() || "";
      const dateB = b.allotmentDate || b.createdAt?.toISOString() || "";
      diff = dateA.localeCompare(dateB);
    }
    return order === "asc" ? diff : -diff;
  });

  return result;
}

/**
 * Normalizes an IPO stock name for unique matching across spreadsheets and database records.
 * Strips out trailing "IPO", "LTD", "LIMITED", extra spaces, punctuation, and converts to lowercase.
 */
export function normalizeIpoName(name: string): string {
  if (!name) return "";
  return name
    .trim()
    .replace(/\s+(ipo|ltd|limited|\(ipo\))$/gi, "")
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Normalizes family member name for case-insensitive and space-insensitive matching.
 */
export function normalizeMemberName(name: string): string {
  if (!name) return "";
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Compares an existing database IPO record (with child trades) against an incoming parsed record.
 * Returns true if all metrics, dates, notes, and individual execution trades are identical.
 */
export function isIpoRecordIdentical(
  existing: ExistingIpoComparisonItem,
  incoming: CreateIpoInput,
  calc: IpoRollForwardCalculations
): boolean {
  // 1. Text & enum fields
  const brokerMatch =
    (existing.broker || "").trim().toLowerCase() ===
    (incoming.broker || "").trim().toLowerCase();
  const dateMatch =
    (existing.allotmentDate || "").trim() ===
    (incoming.allotmentDate || "").trim();
  const notesMatch =
    (existing.notes || "").trim() === (incoming.notes || "").trim();
  const statusMatch = existing.status === calc.status;

  if (!brokerMatch || !dateMatch || !notesMatch || !statusMatch) {
    return false;
  }

  // 2. Numeric allotments and investments
  const issuePriceMatch =
    Math.abs(existing.issuePrice - incoming.issuePrice) <= 0.01;
  const allottedQtyMatch = existing.allottedQty === incoming.allottedQty;
  const totalInvestedMatch =
    Math.abs(existing.totalInvested - calc.totalInvested) <= 0.05;

  if (!issuePriceMatch || !allottedQtyMatch || !totalInvestedMatch) {
    return false;
  }

  // 3. Sell execution totals
  const totalSoldQtyMatch = existing.totalSoldQty === calc.totalSoldQty;
  const grossSellAmountMatch =
    Math.abs(existing.grossSellAmount - calc.grossSellAmount) <= 0.05;
  const avgSellPriceMatch =
    Math.abs(existing.avgSellPrice - calc.avgSellPrice) <= 0.01;
  const brokerChargesMatch =
    Math.abs(existing.brokerCharges - calc.brokerCharges) <= 0.05;
  const netBankCreditMatch =
    Math.abs(existing.netBankCredit - calc.netBankCredit) <= 0.05;
  const netProfitMatch = Math.abs(existing.netProfit - calc.netProfit) <= 0.05;
  const returnPctMatch = Math.abs(existing.returnPct - calc.returnPct) <= 0.05;

  if (
    !totalSoldQtyMatch ||
    !grossSellAmountMatch ||
    !avgSellPriceMatch ||
    !brokerChargesMatch ||
    !netBankCreditMatch ||
    !netProfitMatch ||
    !returnPctMatch
  ) {
    return false;
  }

  // 4. Trades length and item-by-item comparison
  if (existing.trades.length !== incoming.trades.length) {
    return false;
  }

  // Sort trades by sellQty and sellPrice for order-independent comparison
  const sortedExTrades = [...existing.trades].sort(
    (a, b) => a.sellQty - b.sellQty || a.sellPrice - b.sellPrice
  );
  const sortedInTrades = [...incoming.trades].sort(
    (a, b) => a.sellQty - b.sellQty || a.sellPrice - b.sellPrice
  );

  for (let i = 0; i < sortedExTrades.length; i++) {
    const et = sortedExTrades[i];
    const it = sortedInTrades[i];
    const tradePriceMatch = Math.abs(et.sellPrice - it.sellPrice) <= 0.01;
    const tradeQtyMatch = et.sellQty === it.sellQty;
    const expectedInAmount =
      it.sellAmount || Math.round(it.sellPrice * it.sellQty * 100) / 100;
    const tradeAmountMatch = Math.abs(et.sellAmount - expectedInAmount) <= 0.05;
    const tradeDateMatch =
      (et.tradeDate || "").trim() === (it.tradeDate || "").trim();
    const tradeNotesMatch = (et.notes || "").trim() === (it.notes || "").trim();

    if (
      !tradePriceMatch ||
      !tradeQtyMatch ||
      !tradeAmountMatch ||
      !tradeDateMatch ||
      !tradeNotesMatch
    ) {
      return false;
    }
  }

  return true;
}
