import {
  EQUITY_LTCG_EXEMPTION_INR,
  EQUITY_LTCG_HOLDING_DAYS,
  EQUITY_LTCG_RATE,
  EQUITY_STCG_RATE,
} from "@/data/taxRules";
import {
  getFinancialYearLabel,
  isElssScheme,
} from "@/helpers/tax-harvesting/taxRulesHelpers";
import { aggregateRealizedLotsToFyReports } from "@/helpers/tax-harvesting/taxRealizedReports";
import type { RealizedLotMvRow, TaxHarvestingLotMvRow } from "@/types/overview";
import type {
  RealizedSellLot,
  TaxHarvestingLot,
  TaxHarvestingSummary,
} from "@/types/transactions";

interface BuildTaxHarvestingFromMvOptions {
  asOfDate?: string;
  knownMemberNames?: string[];
  deceasedMembers?: Record<string, number | null>;
  holdingMetaBySchemeKey?: Map<
    string,
    {
      cagr?: number | null;
      holdingType?: string | null;
      clientId?: string | null;
      symbol?: string | null;
    }
  >;
}

/**
 * Assembles TaxHarvestingSummary from precomputed mv_all_tax_harvesting_lots
 * and mv_all_realized_lots rows, keeping exit-load & deceased-member logic in JS.
 */
export function buildTaxHarvestingSummaryFromMv(
  openLotRows: TaxHarvestingLotMvRow[],
  realizedLotRows: RealizedLotMvRow[],
  options: BuildTaxHarvestingFromMvOptions = {}
): TaxHarvestingSummary {
  const {
    asOfDate,
    knownMemberNames,
    deceasedMembers,
    holdingMetaBySchemeKey,
  } = options;
  const todayStr = asOfDate || new Date().toISOString().slice(0, 10);

  const deceasedMemberNames = Object.keys(deceasedMembers ?? {}).map((name) =>
    name.trim().toUpperCase()
  );
  const deceasedSet = new Set(deceasedMemberNames);

  const lots: TaxHarvestingLot[] = openLotRows.map((row) => {
    const investedAmount = Number(row.costValue) || 0;
    const currentValue = Number(row.currentValue) || 0;
    const gainLossAmount = Number(row.unrealizedGain) || 0;
    const gainLossPct =
      investedAmount > 0 ? (gainLossAmount / investedAmount) * 100 : 0;
    const holdingDays = Math.max(0, Number(row.holdingDays) || 0);
    const isLtcg = row.taxType === "LTCG";
    const isElssLocked =
      isElssScheme(row.schemeName, row.category) && holdingDays < 1095;

    const meta =
      holdingMetaBySchemeKey?.get(
        `${row.memberId}|${row.schemeId}|${row.folioNo || ""}`
      ) ??
      holdingMetaBySchemeKey?.get(`${row.schemeId}|${row.folioNo || ""}`) ??
      holdingMetaBySchemeKey?.get(String(row.schemeId));

    const cagr =
      meta?.cagr !== undefined && meta?.cagr !== null
        ? meta.cagr
        : investedAmount > 0 && currentValue > 0 && holdingDays >= 1
          ? holdingDays < 30
            ? gainLossPct
            : holdingDays <= 365
              ? (gainLossPct * 365) / holdingDays
              : (Math.pow(currentValue / investedAmount, 365.25 / holdingDays) -
                  1) *
                100
          : null;

    let taxSavingPotential = 0;
    let estimatedTaxLiability = 0;
    if (isLtcg) {
      if (gainLossAmount > 0) {
        estimatedTaxLiability = Math.round(gainLossAmount * EQUITY_LTCG_RATE);
      } else if (gainLossAmount < 0) {
        taxSavingPotential = Math.round(
          Math.abs(gainLossAmount) * EQUITY_LTCG_RATE
        );
      }
    } else {
      if (gainLossAmount > 0) {
        estimatedTaxLiability = Math.round(gainLossAmount * EQUITY_STCG_RATE);
      } else if (gainLossAmount < 0) {
        taxSavingPotential = Math.round(
          Math.abs(gainLossAmount) * EQUITY_STCG_RATE
        );
      }
    }

    const memberName = (row.memberName || "Default").trim();
    return {
      id: `mv-${row.txId}`,
      schemeId: row.schemeId,
      schemeName: row.schemeName,
      category: row.category || "Equity",
      memberName,
      folioNo: row.folioNo || "",
      purchaseDate: row.txDate,
      holdingDays,
      units: Math.round((Number(row.remainingUnits) || 0) * 1000) / 1000,
      purchaseNav: Number(row.buyNav) || 0,
      currentNav: Number(row.currentNav) || 0,
      investedAmount,
      currentValue,
      gainLossAmount,
      gainLossPct: Math.round(gainLossPct * 100) / 100,
      cagr: cagr !== null ? Math.round(cagr * 100) / 100 : null,
      taxType: isLtcg ? "LTCG" : "STCG",
      isElssLocked,
      lockDaysRemaining: isElssLocked ? Math.max(0, 1095 - holdingDays) : 0,
      daysToLtcg: isLtcg
        ? 0
        : Math.max(0, EQUITY_LTCG_HOLDING_DAYS + 1 - holdingDays),
      taxSavingPotential,
      estimatedTaxLiability,
      holdingType: meta?.holdingType || "mutual_fund",
      clientId: meta?.clientId ?? null,
      symbol: meta?.symbol || row.schemeName,
      isMemberDeceased: deceasedSet.has(memberName.toUpperCase()),
    };
  });

  let totalInvested = 0;
  let totalCurrentValue = 0;
  let totalGain = 0;
  let ltcgCurrentValue = 0;
  let ltcgInvested = 0;
  let ltcgGain = 0;
  let stcgCurrentValue = 0;
  let stcgInvested = 0;
  let stcgGain = 0;
  let elssLockedCurrentValue = 0;
  let elssLockedCount = 0;
  let harvestableLtcgGain = 0;
  let totalShortTermLoss = 0;
  let totalLongTermLoss = 0;

  const taxGainHarvestingLots: TaxHarvestingLot[] = [];
  const taxLossHarvestingLots: TaxHarvestingLot[] = [];
  const underperformingExitLots: TaxHarvestingLot[] = [];
  const highNavPruningLots: TaxHarvestingLot[] = [];

  for (const lot of lots) {
    totalInvested += lot.investedAmount;
    totalCurrentValue += lot.currentValue;
    totalGain += lot.gainLossAmount;

    if (lot.isElssLocked) {
      elssLockedCurrentValue += lot.currentValue;
      elssLockedCount += 1;
    }

    if (lot.taxType === "LTCG") {
      ltcgCurrentValue += lot.currentValue;
      ltcgInvested += lot.investedAmount;
      ltcgGain += lot.gainLossAmount;

      if (!lot.isElssLocked) {
        if (lot.gainLossAmount > 0) {
          harvestableLtcgGain += lot.gainLossAmount;
          taxGainHarvestingLots.push(lot);
          if (lot.holdingDays >= 365 && lot.holdingDays <= 1825) {
            highNavPruningLots.push(lot);
          }
        } else if (lot.gainLossAmount < 0) {
          totalLongTermLoss += Math.abs(lot.gainLossAmount);
          taxLossHarvestingLots.push(lot);
        }
      }
    } else {
      stcgCurrentValue += lot.currentValue;
      stcgInvested += lot.investedAmount;
      stcgGain += lot.gainLossAmount;

      if (!lot.isElssLocked && lot.gainLossAmount < 0) {
        totalShortTermLoss += Math.abs(lot.gainLossAmount);
        taxLossHarvestingLots.push(lot);
      }
    }

    if (!lot.isElssLocked && (lot.cagr === null || lot.cagr < 10)) {
      underperformingExitLots.push(lot);
    }
  }

  taxGainHarvestingLots.sort((a, b) => b.gainLossAmount - a.gainLossAmount);
  taxLossHarvestingLots.sort((a, b) => a.gainLossAmount - b.gainLossAmount);
  underperformingExitLots.sort((a, b) => (a.cagr ?? 0) - (b.cagr ?? 0));
  highNavPruningLots.sort((a, b) => a.gainLossPct - b.gainLossPct);

  const activeMembersSet = new Set<string>();
  for (const lot of lots) {
    if (lot.memberName && !deceasedSet.has(lot.memberName.toUpperCase())) {
      activeMembersSet.add(lot.memberName);
    }
  }
  const activeMemberCount = Math.max(1, activeMembersSet.size);

  const ltcgGainsByMember = new Map<string, number>();
  for (const lot of taxGainHarvestingLots) {
    const member = lot.memberName || "Default";
    ltcgGainsByMember.set(
      member,
      (ltcgGainsByMember.get(member) || 0) + lot.gainLossAmount
    );
  }

  const memberExemptionLimit = EQUITY_LTCG_EXEMPTION_INR;
  const ltcgExemptionLimit = activeMemberCount * memberExemptionLimit;
  let totalExemptionUsed = 0;
  let potentialLtcgTaxSaved = 0;

  if (activeMembersSet.size > 0) {
    for (const member of activeMembersSet) {
      const memberGain = ltcgGainsByMember.get(member) || 0;
      const used = Math.min(memberGain, memberExemptionLimit);
      totalExemptionUsed += used;
      potentialLtcgTaxSaved += Math.round(used * EQUITY_LTCG_RATE);
    }
  } else {
    totalExemptionUsed = Math.min(harvestableLtcgGain, ltcgExemptionLimit);
    potentialLtcgTaxSaved = Math.round(totalExemptionUsed * EQUITY_LTCG_RATE);
  }

  const ltcgQuotaUsedPct =
    ltcgExemptionLimit > 0
      ? Math.min(
          100,
          Math.round((totalExemptionUsed / ltcgExemptionLimit) * 1000) / 10
        )
      : 0;
  const ltcgTaxFreeGainRemaining = Math.max(
    0,
    ltcgExemptionLimit - totalExemptionUsed
  );

  const totalLossPotential = totalShortTermLoss + totalLongTermLoss;
  const potentialTaxLossShield = Math.round(
    totalShortTermLoss * EQUITY_STCG_RATE + totalLongTermLoss * EQUITY_LTCG_RATE
  );

  const ltcgPct =
    totalCurrentValue > 0
      ? Math.round((ltcgCurrentValue / totalCurrentValue) * 1000) / 10
      : 0;
  const stcgPct =
    totalCurrentValue > 0
      ? Math.round((stcgCurrentValue / totalCurrentValue) * 1000) / 10
      : 0;

  const realizedLotsByFy = new Map<string, RealizedSellLot[]>();
  const allFySet = new Set<string>();
  const txMemberNames: string[] = [];

  for (const r of realizedLotRows) {
    const fy = r.sellDate ? getFinancialYearLabel(r.sellDate) : r.fyLabel;
    allFySet.add(fy);
    const memberName = (r.memberName || "Default").trim();
    txMemberNames.push(memberName);
    const realizedGain = Number(r.realizedGain) || 0;
    const taxType = r.taxType === "LTCG" ? "LTCG" : "STCG";
    const estimatedTax =
      realizedGain > 0
        ? Math.round(
            realizedGain *
              (taxType === "LTCG" ? EQUITY_LTCG_RATE : EQUITY_STCG_RATE)
          )
        : 0;

    const units = Number(r.units) || 0;
    const costBasis = Number(r.costBasis) || 0;
    const sellAmount = Number(r.sellAmount) || 0;
    const holdingDays = Number(r.holdingDays) || 0;
    const purchaseNav = units > 0 ? costBasis / units : 0;
    const sellNav = units > 0 ? sellAmount / units : 0;
    const realizedGainPct =
      costBasis > 0 ? (realizedGain / costBasis) * 100 : 0;

    const list = realizedLotsByFy.get(fy) ?? [];
    list.push({
      id: r.txId,
      txId: r.txId,
      sellDate: r.sellDate,
      purchaseDate: r.buyDate,
      schemeName: r.schemeName,
      category: r.category,
      folioNo: r.folioNo,
      memberName,
      units,
      purchaseNav,
      sellNav,
      costBasis,
      sellAmount,
      realizedGain,
      realizedGainPct: Math.round(realizedGainPct * 100) / 100,
      cagr: null,
      holdingDays,
      taxType,
      transactionType: "SELL",
      estimatedTax,
      schemeId: r.schemeId,
    });
    realizedLotsByFy.set(fy, list);
  }

  const { currentFyTaxReport, allFyTaxReports } =
    aggregateRealizedLotsToFyReports(
      realizedLotsByFy,
      allFySet,
      todayStr,
      txMemberNames,
      knownMemberNames,
      deceasedMembers
    );

  const computeAssetTypeSummary = (assetLots: TaxHarvestingLot[]) => {
    let invested = 0;
    let currentValue = 0;
    let gain = 0;
    let ltcgG = 0;
    let stcgG = 0;
    let harvestableLtcg = 0;
    let shortTermLoss = 0;
    let longTermLoss = 0;

    for (const l of assetLots) {
      invested += l.investedAmount;
      currentValue += l.currentValue;
      gain += l.gainLossAmount;
      if (l.taxType === "LTCG") {
        if (l.gainLossAmount > 0) {
          ltcgG += l.gainLossAmount;
          if (!l.isElssLocked) harvestableLtcg += l.gainLossAmount;
        } else {
          longTermLoss += Math.abs(l.gainLossAmount);
        }
      } else {
        if (l.gainLossAmount > 0) {
          stcgG += l.gainLossAmount;
        } else {
          shortTermLoss += Math.abs(l.gainLossAmount);
        }
      }
    }

    return {
      invested: Math.round(invested),
      currentValue: Math.round(currentValue),
      gain: Math.round(gain),
      ltcgGain: Math.round(ltcgG),
      stcgGain: Math.round(stcgG),
      harvestableLtcg: Math.round(harvestableLtcg),
      totalLossPotential: Math.round(shortTermLoss + longTermLoss),
      potentialTaxLossShield: Math.round(
        shortTermLoss * EQUITY_STCG_RATE + longTermLoss * EQUITY_LTCG_RATE
      ),
    };
  };

  return {
    totalInvested: Math.round(totalInvested),
    totalCurrentValue: Math.round(totalCurrentValue),
    totalGain: Math.round(totalGain),
    ltcgCurrentValue: Math.round(ltcgCurrentValue),
    ltcgInvested: Math.round(ltcgInvested),
    ltcgGain: Math.round(ltcgGain),
    ltcgPct,
    stcgCurrentValue: Math.round(stcgCurrentValue),
    stcgInvested: Math.round(stcgInvested),
    stcgGain: Math.round(stcgGain),
    stcgPct,
    elssLockedCurrentValue: Math.round(elssLockedCurrentValue),
    elssLockedCount,
    activeMemberCount,
    deceasedMemberNames,
    ltcgExemptionLimit,
    harvestableLtcgGain: Math.round(harvestableLtcgGain),
    ltcgQuotaUsedPct,
    ltcgTaxFreeGainRemaining: Math.round(ltcgTaxFreeGainRemaining),
    potentialLtcgTaxSaved,
    totalShortTermLoss: Math.round(totalShortTermLoss),
    totalLongTermLoss: Math.round(totalLongTermLoss),
    totalLossPotential: Math.round(totalLossPotential),
    potentialTaxLossShield,
    taxGainHarvestingLots,
    taxLossHarvestingLots,
    underperformingExitLots,
    highNavPruningLots,
    allLots: lots,
    stocksSummary: computeAssetTypeSummary(
      lots.filter((l) => l.holdingType === "equity")
    ),
    fundsSummary: computeAssetTypeSummary(
      lots.filter((l) => l.holdingType !== "equity")
    ),
    currentFyTaxReport,
    allFyTaxReports,
  };
}
