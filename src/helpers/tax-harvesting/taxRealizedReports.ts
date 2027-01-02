import {
  getFinancialYearLabel,
  getFinancialYearBounds,
  getMemberExemptionLimit,
  isDebtFundScheme,
} from "@/helpers/tax-harvesting/taxRulesHelpers";
import {
  DEBT_LTCG_LEGACY_HOLDING_DAYS,
  DEBT_SPECIFIED_FUND_CUTOFF_DATE,
  DEFAULT_DEBT_TAX_RATE_PCT,
  EQUITY_LTCG_EXEMPTION_INR,
  EQUITY_LTCG_HOLDING_DAYS,
  EQUITY_LTCG_RATE,
  EQUITY_STCG_RATE,
} from "@/data/taxRules";
import type {
  RealizedSellLot,
  MemberFyTaxSummary,
  CurrentFyTaxReport,
  RawTxItem,
  BuyQueueLot,
} from "@/types/transactions";
import type { ExtendedTaxType } from "@/types/taxHarvesting";
import { calculateTransactionHoldingDays } from "@/utils/dates";
import {
  isBuyTransactionType,
  isSellTransactionType,
} from "@/helpers/transactions";

export function calculateRealizedFyTaxReports(
  transactions: RawTxItem[] = [],
  reportDate?: string,
  knownMemberNames?: string[],
  debtTaxRatePct: number = DEFAULT_DEBT_TAX_RATE_PCT,
  deceasedMembers?: Record<string, number | null>
): {
  currentFyTaxReport: CurrentFyTaxReport;
  allFyTaxReports: Record<string, CurrentFyTaxReport>;
} {
  const todayStr = reportDate || new Date().toISOString().slice(0, 10);
  const currentFyLabel = getFinancialYearLabel(todayStr);

  // Sort all transactions chronologically (ascending by date, BUYs before SELLs on same day)
  const sortedTxs = [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const aIsBuy = isBuyTransactionType(a.type);
    const bIsBuy = isBuyTransactionType(b.type);
    if (aIsBuy && !bIsBuy) return -1;
    if (!aIsBuy && bIsBuy) return 1;
    return a.id - b.id;
  });

  // Group BUY queues by key: memberName|schemeName|folioNo
  const buyLotsByKey = new Map<string, BuyQueueLot[]>();
  const realizedLotsByFy = new Map<string, RealizedSellLot[]>();
  const allFySet = new Set<string>();
  allFySet.add(currentFyLabel);

  for (const tx of sortedTxs) {
    const memberName = (tx.memberName || "Default").trim();
    const schemeName = (tx.schemeName || "Unknown Scheme").trim();
    const folioNo = (tx.folioNo || "").trim();
    const key = `${memberName}|${schemeName}|${folioNo}`;
    const category = tx.schemeCategory || null;

    const isBuy = isBuyTransactionType(tx.type);
    const isSell =
      isSellTransactionType(tx.type) ||
      isSellTransactionType(tx.transactionType || "");

    const units = Math.abs(tx.units || 0);
    const nav = Math.abs(tx.nav || 0);
    const amount = Math.abs(tx.amount || 0);

    if (isBuy && units > 0) {
      const existing = buyLotsByKey.get(key) || [];
      existing.push({
        id: tx.id,
        date: tx.date,
        schemeName,
        category,
        folioNo,
        memberName,
        units,
        nav: nav > 0 ? nav : amount / units,
        amount,
        transactionType: tx.transactionType || tx.type,
        schemeId: tx.schemeId || null,
      });
      buyLotsByKey.set(key, existing);
    } else if (isSell && units > 0) {
      const fy = getFinancialYearLabel(tx.date);
      allFySet.add(fy);

      let remainingSellUnits = units;
      const sellNav = nav > 0 ? nav : units > 0 ? amount / units : 0;
      const buyQueue = buyLotsByKey.get(key) || [];

      while (remainingSellUnits > 0.0001 && buyQueue.length > 0) {
        const earliestBuy = buyQueue[0];
        const matchedUnits = Math.min(earliestBuy.units, remainingSellUnits);
        const unitCost =
          earliestBuy.units > 0
            ? earliestBuy.amount / earliestBuy.units
            : earliestBuy.nav;
        const matchedCost = Math.round(matchedUnits * unitCost * 100) / 100;
        const matchedSellAmt =
          units > 0
            ? Math.round((matchedUnits / units) * amount * 100) / 100
            : Math.round(matchedUnits * sellNav * 100) / 100;
        const realizedGain =
          Math.round((matchedSellAmt - matchedCost) * 100) / 100;
        const realizedGainPct =
          matchedCost > 0
            ? Math.round((realizedGain / matchedCost) * 100 * 100) / 100
            : 0;

        const holdingDays = calculateTransactionHoldingDays(
          earliestBuy.date,
          tx.date
        );
        const isDebt = isDebtFundScheme(schemeName, category);
        let taxType: ExtendedTaxType = "STCG";
        let estimatedTax = 0;

        if (isDebt) {
          if (earliestBuy.date >= DEBT_SPECIFIED_FUND_CUTOFF_DATE) {
            taxType = "DEBT_SLAB";
          } else {
            taxType =
              holdingDays > DEBT_LTCG_LEGACY_HOLDING_DAYS
                ? "DEBT_LTCG"
                : "DEBT_SLAB";
          }
          estimatedTax =
            realizedGain > 0 && debtTaxRatePct > 0
              ? Math.round(realizedGain * (debtTaxRatePct / 100))
              : 0;
        } else {
          const isLtcg = holdingDays > EQUITY_LTCG_HOLDING_DAYS;
          taxType = isLtcg ? "LTCG" : "STCG";
          estimatedTax =
            taxType === "LTCG"
              ? realizedGain > 0
                ? Math.round(realizedGain * EQUITY_LTCG_RATE)
                : 0
              : realizedGain > 0
                ? Math.round(realizedGain * EQUITY_STCG_RATE)
                : 0;
        }

        let cagr: number | null = null;
        if (holdingDays >= 30 && matchedCost > 0 && matchedSellAmt > 0) {
          const years = holdingDays / 365.25;
          cagr =
            years > 0
              ? Math.round(
                  (Math.pow(matchedSellAmt / matchedCost, 1 / years) - 1) *
                    100 *
                    100
                ) / 100
              : null;
        }

        const realizedLot: RealizedSellLot = {
          id: `realized-${tx.id}-${earliestBuy.id}`,
          memberName,
          schemeName,
          category,
          folioNo,
          sellDate: tx.date,
          purchaseDate: earliestBuy.date,
          holdingDays,
          units: Math.round(matchedUnits * 1000) / 1000,
          sellNav,
          purchaseNav: earliestBuy.nav,
          sellAmount: matchedSellAmt,
          costBasis: matchedCost,
          realizedGain,
          realizedGainPct,
          cagr,
          taxType,
          isDebtFund: isDebt,
          transactionType: tx.transactionType || tx.type,
          estimatedTax,
          schemeId: tx.schemeId || earliestBuy.schemeId || null,
          txId: tx.id,
        };

        const existingFyLots = realizedLotsByFy.get(fy) || [];
        existingFyLots.push(realizedLot);
        realizedLotsByFy.set(fy, existingFyLots);

        // Deduct matched units
        earliestBuy.units -= matchedUnits;
        earliestBuy.amount -= matchedCost;
        remainingSellUnits -= matchedUnits;

        if (earliestBuy.units <= 0.0001) {
          buyQueue.shift();
        }
      }

      // If sell units exceeded known buys (fallback remaining lot)
      if (remainingSellUnits > 0.0001) {
        const matchedCost = 0;
        const matchedSellAmt =
          units > 0
            ? Math.round((remainingSellUnits / units) * amount * 100) / 100
            : Math.round(remainingSellUnits * sellNav * 100) / 100;
        const realizedGain = matchedSellAmt;
        const realizedGainPct = 100;
        const holdingDays = EQUITY_LTCG_HOLDING_DAYS + 1;
        const isDebt = isDebtFundScheme(schemeName, category);
        const taxType: ExtendedTaxType = isDebt ? "DEBT_SLAB" : "LTCG";
        const estimatedTax = isDebt
          ? realizedGain > 0 && debtTaxRatePct > 0
            ? Math.round(realizedGain * (debtTaxRatePct / 100))
            : 0
          : Math.round(realizedGain * EQUITY_LTCG_RATE);

        const realizedLot: RealizedSellLot = {
          id: `realized-${tx.id}-unmatched`,
          memberName,
          schemeName,
          category,
          folioNo,
          sellDate: tx.date,
          purchaseDate: tx.date,
          holdingDays,
          units: Math.round(remainingSellUnits * 1000) / 1000,
          sellNav,
          purchaseNav: 0,
          sellAmount: matchedSellAmt,
          costBasis: matchedCost,
          realizedGain,
          realizedGainPct,
          cagr: null,
          taxType,
          isDebtFund: isDebt,
          transactionType: tx.transactionType || tx.type,
          estimatedTax,
          schemeId: tx.schemeId || null,
          txId: tx.id,
        };

        const existingFyLots = realizedLotsByFy.get(fy) || [];
        existingFyLots.push(realizedLot);
        realizedLotsByFy.set(fy, existingFyLots);
      }
    }
  }

  // Sorted FY list (newest first)
  return aggregateRealizedLotsToFyReports(
    realizedLotsByFy,
    allFySet,
    todayStr,
    sortedTxs.map((t) => (t.memberName || "Default").trim()),
    knownMemberNames,
    deceasedMembers
  );
}

export function aggregateRealizedLotsToFyReports(
  realizedLotsByFy: Map<string, RealizedSellLot[]>,
  allFySet: Set<string>,
  todayStr: string,
  txMemberNames: string[],
  knownMemberNames?: string[],
  deceasedMembers?: Record<string, number | null>
): {
  currentFyTaxReport: CurrentFyTaxReport;
  allFyTaxReports: Record<string, CurrentFyTaxReport>;
} {
  const currentFyLabel = getFinancialYearLabel(todayStr);
  allFySet.add(currentFyLabel);
  const availableFinancialYears = Array.from(allFySet).sort((a, b) =>
    b.localeCompare(a)
  );

  const allFyTaxReports: Record<string, CurrentFyTaxReport> = {};

  for (const fy of availableFinancialYears) {
    const fyLots = realizedLotsByFy.get(fy) || [];
    const bounds = getFinancialYearBounds(fy);

    // Group lots by member
    const lotsByMember = new Map<string, RealizedSellLot[]>();
    for (const lot of fyLots) {
      const m = lot.memberName || "Default";
      const existing = lotsByMember.get(m) || [];
      existing.push(lot);
      lotsByMember.set(m, existing);
    }

    const members: MemberFyTaxSummary[] = [];

    const allMembersSet = new Set([
      ...txMemberNames,
      ...(knownMemberNames ?? []),
    ]);
    const allMembersInPortfolio = Array.from(allMembersSet).sort();

    const knownMembersSet = knownMemberNames
      ? new Set(knownMemberNames.map((n) => n.trim()))
      : null;

    for (const memberName of allMembersInPortfolio) {
      const memberLots = lotsByMember.get(memberName) || [];
      const normMember = memberName.trim().toUpperCase();
      const deceasedFy = deceasedMembers?.[normMember];
      const isDeceased =
        deceasedMembers !== undefined &&
        normMember in deceasedMembers &&
        (deceasedFy == null || bounds.startYear >= deceasedFy);

      // If deceased from their effective FY onwards and has 0 sell transactions in that FY, exclude from list
      if (isDeceased && memberLots.length === 0) {
        continue;
      }

      // When a known-members list is provided: exclude the fallback "Default" pseudo-member
      // if it has no sell transactions. (Default arises from unresolved memberId mappings.)
      if (
        knownMembersSet !== null &&
        !knownMembersSet.has(memberName) &&
        memberLots.length === 0
      ) {
        continue;
      }

      let totalSellProceeds = 0;
      let totalSellUnits = 0;
      let totalCostBasis = 0;
      let realizedLtcgGain = 0;
      let realizedLtclLoss = 0;
      let realizedStcgGain = 0;
      let realizedStclLoss = 0;
      let realizedDebtGain = 0;
      let debtTaxPayable = 0;

      for (const lot of memberLots) {
        totalSellProceeds += lot.sellAmount;
        totalSellUnits += lot.units;
        totalCostBasis += lot.costBasis;

        if (lot.taxType === "LTCG") {
          if (lot.realizedGain > 0) {
            realizedLtcgGain += lot.realizedGain;
          } else {
            realizedLtclLoss += Math.abs(lot.realizedGain);
          }
        } else if (lot.taxType === "STCG") {
          if (lot.realizedGain > 0) {
            realizedStcgGain += lot.realizedGain;
          } else {
            realizedStclLoss += Math.abs(lot.realizedGain);
          }
        } else {
          // Debt fund lot (DEBT_SLAB or DEBT_LTCG)
          realizedDebtGain += lot.realizedGain;
          debtTaxPayable += lot.estimatedTax;
        }
      }

      // Net Equity Gains after same-category loss setoff
      const netRealizedLtcg =
        Math.round((realizedLtcgGain - realizedLtclLoss) * 100) / 100;
      const netRealizedStcg =
        Math.round((realizedStcgGain - realizedStclLoss) * 100) / 100;

      // Section 112A annual exemption limit per PAN/member for this FY (exclusively for Equity LTCG)
      const ltcgExemptionLimit = getMemberExemptionLimit(
        memberName,
        bounds.startYear,
        deceasedMembers
      );
      const positiveLtcg = Math.max(0, netRealizedLtcg);
      const ltcgLimitUtilized = Math.min(positiveLtcg, ltcgExemptionLimit);
      const ltcgLimitRemaining = Math.max(0, ltcgExemptionLimit - positiveLtcg);
      const ltcgLimitUtilizedPct =
        ltcgExemptionLimit > 0
          ? Math.min(
              100,
              Math.round((ltcgLimitUtilized / ltcgExemptionLimit) * 1000) / 10
            )
          : 0;

      // Equity LTCG Tax @ 12.5% on gains exceeding exemption limit
      const taxableLtcg = Math.max(0, netRealizedLtcg - ltcgExemptionLimit);
      const ltcgTaxPayable = Math.round(taxableLtcg * EQUITY_LTCG_RATE);

      // Equity STCG Tax @ 20% on net positive STCG
      const taxableStcg = Math.max(0, netRealizedStcg);
      const stcgTaxPayable = Math.round(taxableStcg * EQUITY_STCG_RATE);

      const totalNetGain =
        Math.round(
          (netRealizedLtcg + netRealizedStcg + realizedDebtGain) * 100
        ) / 100;
      const totalTaxPayable = ltcgTaxPayable + stcgTaxPayable + debtTaxPayable;

      members.push({
        memberName,
        totalSellProceeds: Math.round(totalSellProceeds),
        totalSellUnits: Math.round(totalSellUnits * 1000) / 1000,
        totalCostBasis: Math.round(totalCostBasis),
        realizedLtcgGain: Math.round(realizedLtcgGain),
        realizedLtclLoss: Math.round(realizedLtclLoss),
        netRealizedLtcg: Math.round(netRealizedLtcg),
        ltcgExemptionLimit,
        ltcgLimitUtilized: Math.round(ltcgLimitUtilized),
        ltcgLimitRemaining: Math.round(ltcgLimitRemaining),
        ltcgLimitUtilizedPct,
        ltcgTaxPayable,
        realizedStcgGain: Math.round(realizedStcgGain),
        realizedStclLoss: Math.round(realizedStclLoss),
        netRealizedStcg: Math.round(netRealizedStcg),
        stcgTaxPayable,
        realizedDebtGain: Math.round(realizedDebtGain * 100) / 100,
        debtTaxPayable,
        totalNetGain,
        totalTaxPayable,
        sellTransactionCount: memberLots.length,
        soldLots: memberLots.sort((a, b) =>
          b.sellDate.localeCompare(a.sellDate)
        ),
      });
    }

    // Sort members: Sells > 0 at the top, sorted by sold count desc, then proceeds desc, then alphabetical
    members.sort((a, b) => {
      if (b.sellTransactionCount !== a.sellTransactionCount) {
        return b.sellTransactionCount - a.sellTransactionCount;
      }
      if (b.totalSellProceeds !== a.totalSellProceeds) {
        return b.totalSellProceeds - a.totalSellProceeds;
      }
      return a.memberName.localeCompare(b.memberName);
    });

    // Totals across all members in this FY
    const totalSellProceeds = members.reduce(
      (sum, m) => sum + m.totalSellProceeds,
      0
    );
    const totalCostBasis = members.reduce(
      (sum, m) => sum + m.totalCostBasis,
      0
    );
    const totalRealizedLtcg = members.reduce(
      (sum, m) => sum + m.netRealizedLtcg,
      0
    );
    const totalRealizedStcg = members.reduce(
      (sum, m) => sum + m.netRealizedStcg,
      0
    );
    const totalRealizedDebt = members.reduce(
      (sum, m) => sum + m.realizedDebtGain,
      0
    );
    const totalNetRealizedGain = members.reduce(
      (sum, m) => sum + m.totalNetGain,
      0
    );

    const totalLtcgExemptionLimit = members.reduce(
      (sum, m) => sum + m.ltcgExemptionLimit,
      0
    );
    const totalLtcgLimitUtilized = members.reduce(
      (sum, m) => sum + m.ltcgLimitUtilized,
      0
    );
    const totalLtcgLimitRemaining = members.reduce(
      (sum, m) => sum + m.ltcgLimitRemaining,
      0
    );
    const totalLtcgLimitUtilizedPct =
      totalLtcgExemptionLimit > 0
        ? Math.min(
            100,
            Math.round(
              (totalLtcgLimitUtilized / totalLtcgExemptionLimit) * 1000
            ) / 10
          )
        : 0;

    const totalLtcgTaxPayable = members.reduce(
      (sum, m) => sum + m.ltcgTaxPayable,
      0
    );
    const totalStcgTaxPayable = members.reduce(
      (sum, m) => sum + m.stcgTaxPayable,
      0
    );
    const totalDebtTaxPayable = members.reduce(
      (sum, m) => sum + m.debtTaxPayable,
      0
    );
    const totalTaxPayable =
      totalLtcgTaxPayable + totalStcgTaxPayable + totalDebtTaxPayable;
    const sellTransactionCount = fyLots.length;

    allFyTaxReports[fy] = {
      financialYear: fy,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      totalSellProceeds,
      totalCostBasis,
      totalRealizedLtcg,
      totalRealizedStcg,
      totalRealizedDebt,
      totalNetRealizedGain,
      totalLtcgExemptionLimit,
      totalLtcgLimitUtilized,
      totalLtcgLimitRemaining,
      totalLtcgLimitUtilizedPct,
      totalLtcgTaxPayable,
      totalStcgTaxPayable,
      totalDebtTaxPayable,
      totalTaxPayable,
      sellTransactionCount,
      members,
      availableFinancialYears,
    };
  }

  const currentFyTaxReport = allFyTaxReports[currentFyLabel] ||
    allFyTaxReports[availableFinancialYears[0]] || {
      financialYear: currentFyLabel,
      startDate: getFinancialYearBounds(currentFyLabel).startDate,
      endDate: getFinancialYearBounds(currentFyLabel).endDate,
      totalSellProceeds: 0,
      totalCostBasis: 0,
      totalRealizedLtcg: 0,
      totalRealizedStcg: 0,
      totalRealizedDebt: 0,
      totalNetRealizedGain: 0,
      totalLtcgExemptionLimit: EQUITY_LTCG_EXEMPTION_INR,
      totalLtcgLimitUtilized: 0,
      totalLtcgLimitRemaining: EQUITY_LTCG_EXEMPTION_INR,
      totalLtcgLimitUtilizedPct: 0,
      totalLtcgTaxPayable: 0,
      totalStcgTaxPayable: 0,
      totalDebtTaxPayable: 0,
      totalTaxPayable: 0,
      sellTransactionCount: 0,
      members: [],
      availableFinancialYears,
    };

  return { currentFyTaxReport, allFyTaxReports };
}
