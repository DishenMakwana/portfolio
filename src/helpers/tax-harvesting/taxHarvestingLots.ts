import {
  isElssScheme,
  getTaxHorizon,
} from "@/helpers/tax-harvesting/taxRulesHelpers";
import { calculateRealizedFyTaxReports } from "@/helpers/tax-harvesting/taxRealizedReports";
import {
  DEBT_LTCG_LEGACY_HOLDING_DAYS,
  DEFAULT_DEBT_TAX_RATE_PCT,
  EQUITY_LTCG_EXEMPTION_INR,
  EQUITY_LTCG_HOLDING_DAYS,
  EQUITY_LTCG_RATE,
  EQUITY_STCG_RATE,
} from "@/data/taxRules";
import type {
  TaxHarvestingLot,
  TaxHarvestingSummary,
  RawHoldingItem,
  RawTxItem,
  ActiveBuyLot,
} from "@/types/transactions";
import type { CapitalGainsTaxType } from "@/types/taxHarvesting";
import {
  isBuyTransactionType,
  isSellTransactionType,
} from "@/helpers/transactions";

/**
 * Builds comprehensive Tax Harvesting data across portfolio lots.
 */
export function buildPortfolioTaxHarvestingData(
  holdings: RawHoldingItem[],
  transactions: RawTxItem[] = [],
  asOfDate?: string,
  knownMemberNames?: string[],
  debtTaxRatePct: number = DEFAULT_DEBT_TAX_RATE_PCT,
  deceasedMembers?: Record<string, number | null>
): TaxHarvestingSummary {
  const todayStr = asOfDate || new Date().toISOString().slice(0, 10);
  const lots: TaxHarvestingLot[] = [];

  // 1. Sort all transactions chronologically (ascending by date, BUYs before SELLs on same day)
  const sortedTxs = [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const aIsBuy = isBuyTransactionType(a.type);
    const bIsBuy = isBuyTransactionType(b.type);
    if (aIsBuy && !bIsBuy) return -1;
    if (!aIsBuy && bIsBuy) return 1;
    return a.id - b.id;
  });

  // 2. Build FIFO buy queues per holding key and deduct all past SELL redemptions
  const buyLotsByKey = new Map<string, ActiveBuyLot[]>();

  for (const tx of sortedTxs) {
    const memberName = (tx.memberName || "").trim();
    const schemeName = (tx.schemeName || "").trim();
    const folioNo = (tx.folioNo || "").trim();
    const key = `${memberName}|${schemeName}|${folioNo}`;
    const fallbackKey = `${schemeName}|${folioNo}`;

    const isBuy = isBuyTransactionType(tx.type);
    const isSell =
      isSellTransactionType(tx.type) ||
      isSellTransactionType(tx.transactionType || "");

    const units = Math.abs(tx.units || 0);
    const nav = Math.abs(tx.nav || 0);
    const amount = Math.abs(tx.amount || 0);

    if (isBuy && units > 0) {
      const pNav = nav > 0 ? nav : amount > 0 ? amount / units : 10;
      const lot: ActiveBuyLot = {
        id: tx.id,
        date: tx.date,
        schemeName,
        category: tx.schemeCategory,
        folioNo,
        memberName,
        units,
        purchaseNav: pNav,
        amount: amount > 0 ? amount : units * pNav,
        schemeId: tx.schemeId || null,
      };

      const existing = buyLotsByKey.get(key) || [];
      existing.push({ ...lot });
      buyLotsByKey.set(key, existing);

      if (key !== fallbackKey) {
        const existingFallback = buyLotsByKey.get(fallbackKey) || [];
        existingFallback.push({ ...lot });
        buyLotsByKey.set(fallbackKey, existingFallback);
      }
    } else if (isSell && units > 0) {
      let remainingSellUnits = units;

      const queue =
        buyLotsByKey.get(key) || buyLotsByKey.get(fallbackKey) || [];
      while (remainingSellUnits > 0.0001 && queue.length > 0) {
        const earliestBuy = queue[0];
        const matchedUnits = Math.min(earliestBuy.units, remainingSellUnits);
        earliestBuy.units -= matchedUnits;
        earliestBuy.amount -= matchedUnits * earliestBuy.purchaseNav;
        remainingSellUnits -= matchedUnits;

        if (earliestBuy.units <= 0.0001) {
          queue.shift();
        }
      }
    }
  }

  // 3. Generate active lot items matching live holdings
  for (const holding of holdings) {
    if (
      holding.currentValue <= 0 &&
      (!holding.balanceUnits || holding.balanceUnits <= 0)
    ) {
      continue;
    }

    const memberName = (holding.memberName || "").trim();
    const schemeName = (holding.schemeName || "").trim();
    const folioNo = (holding.folioNo || "").trim();
    const key = `${memberName}|${schemeName}|${folioNo}`;
    const fallbackKey = `${schemeName}|${folioNo}`;

    const rawActiveLots =
      buyLotsByKey.get(key) && buyLotsByKey.get(key)!.length > 0
        ? buyLotsByKey.get(key)!
        : buyLotsByKey.get(fallbackKey) || [];

    const activeLots = rawActiveLots.filter((lot) => lot.units > 0.0001);

    const cNav =
      holding.currentNav && holding.currentNav > 0
        ? holding.currentNav
        : holding.balanceUnits && holding.balanceUnits > 0
          ? holding.currentValue / holding.balanceUnits
          : holding.purchaseNav || 10;

    if (activeLots && activeLots.length > 0) {
      const totalLotUnits = activeLots.reduce((sum, l) => sum + l.units, 0);
      const balanceUnits =
        holding.balanceUnits && holding.balanceUnits > 0
          ? holding.balanceUnits
          : totalLotUnits;

      // Scale lot units to match holding's exact active balanceUnits
      const unitScale =
        totalLotUnits > 0 && balanceUnits > 0
          ? balanceUnits / totalLotUnits
          : 1;

      for (const lot of activeLots) {
        const lotUnits = Math.round(lot.units * unitScale * 1000) / 1000;
        if (lotUnits <= 0) continue;

        const horizon = getTaxHorizon(
          lot.date,
          holding.category,
          holding.schemeName,
          todayStr
        );
        const lotPurchaseNav =
          lot.purchaseNav > 0 ? lot.purchaseNav : lot.amount / lot.units;
        const lotInvested = Math.round(lotUnits * lotPurchaseNav * 100) / 100;
        const lotCurrentValue = Math.round(lotUnits * cNav * 100) / 100;
        const lotGain = Math.round((lotCurrentValue - lotInvested) * 100) / 100;
        const lotGainPct = lotInvested > 0 ? (lotGain / lotInvested) * 100 : 0;

        // CAGR
        let lotCagr: number | null = null;
        if (
          horizon.holdingDays >= 30 &&
          lotInvested > 0 &&
          lotCurrentValue > 0
        ) {
          const years = horizon.holdingDays / 365.25;
          lotCagr =
            years > 0
              ? (Math.pow(lotCurrentValue / lotInvested, 1 / years) - 1) * 100
              : null;
        }

        // Tax saving potential
        let taxSavingPotential = 0;
        let estimatedTaxLiability = 0;

        if (horizon.taxType === "LTCG") {
          if (lotGain > 0) {
            taxSavingPotential = Math.round(lotGain * EQUITY_LTCG_RATE);
            estimatedTaxLiability = Math.round(lotGain * EQUITY_LTCG_RATE);
          } else if (lotGain < 0) {
            taxSavingPotential = Math.round(
              Math.abs(lotGain) * EQUITY_LTCG_RATE
            );
          }
        } else {
          if (lotGain > 0) {
            estimatedTaxLiability = Math.round(lotGain * EQUITY_STCG_RATE);
          } else if (lotGain < 0) {
            taxSavingPotential = Math.round(
              Math.abs(lotGain) * EQUITY_STCG_RATE
            );
          }
        }

        lots.push({
          id: `${holding.id}-${lot.id}`,
          schemeId: holding.schemeId ?? lot.schemeId ?? null,
          schemeName: holding.schemeName,
          category: holding.category,
          memberName: lot.memberName || holding.memberName,
          folioNo: holding.folioNo,
          purchaseDate: lot.date,
          holdingDays: horizon.holdingDays,
          units: lotUnits,
          purchaseNav: lotPurchaseNav,
          currentNav: cNav,
          investedAmount: lotInvested,
          currentValue: lotCurrentValue,
          gainLossAmount: lotGain,
          gainLossPct: lotGainPct,
          cagr: lotCagr,
          taxType: horizon.taxType as CapitalGainsTaxType,
          isElssLocked: horizon.isElssLocked,
          lockDaysRemaining: horizon.lockDaysRemaining,
          daysToLtcg: horizon.daysToLtcg,
          taxSavingPotential,
          estimatedTaxLiability,
          holdingType: holding.holdingType || "mutual_fund",
          clientId: holding.clientId || null,
          symbol: holding.symbol || holding.schemeName,
        });
      }
    } else {
      // Fallback: Use holding level data as a single lot
      const isLtcg = holding.holdingDays > EQUITY_LTCG_HOLDING_DAYS;
      const isElss = isElssScheme(holding.category, holding.schemeName);
      const isElssLocked =
        isElss && holding.holdingDays < DEBT_LTCG_LEGACY_HOLDING_DAYS;

      const lotGain = holding.gain;
      const lotGainPct =
        holding.purchaseValue > 0
          ? (holding.gain / holding.purchaseValue) * 100
          : 0;

      let taxSavingPotential = 0;
      let estimatedTaxLiability = 0;
      if (isLtcg) {
        if (lotGain > 0) {
          taxSavingPotential = Math.round(lotGain * EQUITY_LTCG_RATE);
          estimatedTaxLiability = Math.round(lotGain * EQUITY_LTCG_RATE);
        } else if (lotGain < 0) {
          taxSavingPotential = Math.round(Math.abs(lotGain) * EQUITY_LTCG_RATE);
        }
      } else {
        if (lotGain > 0) {
          estimatedTaxLiability = Math.round(lotGain * EQUITY_STCG_RATE);
        } else if (lotGain < 0) {
          taxSavingPotential = Math.round(Math.abs(lotGain) * EQUITY_STCG_RATE);
        }
      }

      lots.push({
        id: `holding-${holding.id}`,
        schemeId: holding.schemeId,
        schemeName: holding.schemeName,
        category: holding.category,
        memberName: holding.memberName,
        folioNo: holding.folioNo,
        purchaseDate: todayStr,
        holdingDays: holding.holdingDays,
        units: holding.balanceUnits || 0,
        purchaseNav: holding.purchaseNav || 0,
        currentNav: cNav,
        investedAmount: holding.purchaseValue,
        currentValue: holding.currentValue,
        gainLossAmount: lotGain,
        gainLossPct: lotGainPct,
        cagr: holding.cagr,
        taxType: isLtcg ? "LTCG" : "STCG",
        isElssLocked,
        lockDaysRemaining: isElssLocked
          ? Math.max(0, 1095 - holding.holdingDays)
          : 0,
        daysToLtcg: isLtcg ? 0 : Math.max(0, 366 - holding.holdingDays),
        taxSavingPotential,
        estimatedTaxLiability,
        holdingType: holding.holdingType || "mutual_fund",
        clientId: holding.clientId || null,
        symbol: holding.symbol || holding.schemeName,
      });
    }
  }

  const deceasedMemberNames = Object.keys(deceasedMembers ?? {}).map((name) =>
    name.trim().toUpperCase()
  );
  const deceasedSet = new Set(deceasedMemberNames);
  for (const lot of lots) {
    lot.isMemberDeceased = deceasedSet.has(
      (lot.memberName || "").trim().toUpperCase()
    );
  }

  // Aggregation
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

          // 1-5 Year Horizon High Purchase NAV LTCG Pruning Lots (365 to 1825 days)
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

      if (!lot.isElssLocked) {
        if (lot.gainLossAmount < 0) {
          totalShortTermLoss += Math.abs(lot.gainLossAmount);
          taxLossHarvestingLots.push(lot);
        }
      }
    }

    // Underperforming / Low return free lots (< 10% CAGR or negative)
    if (!lot.isElssLocked && (lot.cagr === null || lot.cagr < 10)) {
      underperformingExitLots.push(lot);
    }
  }

  // Sort lots for actionability
  taxGainHarvestingLots.sort((a, b) => b.gainLossAmount - a.gainLossAmount);
  taxLossHarvestingLots.sort((a, b) => a.gainLossAmount - b.gainLossAmount);
  underperformingExitLots.sort((a, b) => (a.cagr ?? 0) - (b.cagr ?? 0));
  // Sort high NAV pruning lots by lowest gain % first (highest purchase NAV relative to current price)
  highNavPruningLots.sort((a, b) => a.gainLossPct - b.gainLossPct);

  // Calculate unique active family members from holdings and lots (excluding deceased members for active exemption)
  const activeMembersSet = new Set<string>();
  for (const holding of holdings) {
    if (holding.memberName && holding.memberName.trim()) {
      const name = holding.memberName.trim();
      if (!deceasedSet.has(name.toUpperCase())) {
        activeMembersSet.add(name);
      }
    }
  }
  for (const lot of lots) {
    if (lot.memberName && lot.memberName.trim()) {
      const name = lot.memberName.trim();
      if (!deceasedSet.has(name.toUpperCase())) {
        activeMembersSet.add(name);
      }
    }
  }
  const activeMemberCount = Math.max(1, activeMembersSet.size);

  // Group harvestable LTCG by member for per-person Section 112A exemption (₹1.25L per member per FY)
  const ltcgGainsByMember = new Map<string, number>();
  for (const lot of taxGainHarvestingLots) {
    const member = lot.memberName?.trim() || "Default";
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

  // Realized SELL transactions tax & exemption tracking (Current FY and all FYs)
  const { currentFyTaxReport, allFyTaxReports } = calculateRealizedFyTaxReports(
    transactions,
    asOfDate,
    knownMemberNames,
    debtTaxRatePct,
    deceasedMembers
  );

  // Compute asset-type specific summaries (Direct Equity Stocks vs Mutual Funds)
  const computeAssetTypeSummary = (assetLots: TaxHarvestingLot[]) => {
    let invested = 0;
    let currentValue = 0;
    let gain = 0;
    let ltcgGain = 0;
    let stcgGain = 0;
    let harvestableLtcg = 0;
    let shortTermLoss = 0;
    let longTermLoss = 0;

    for (const l of assetLots) {
      invested += l.investedAmount;
      currentValue += l.currentValue;
      gain += l.gainLossAmount;
      if (l.taxType === "LTCG") {
        if (l.gainLossAmount > 0) {
          ltcgGain += l.gainLossAmount;
          if (!l.isElssLocked) harvestableLtcg += l.gainLossAmount;
        } else {
          longTermLoss += Math.abs(l.gainLossAmount);
        }
      } else {
        if (l.gainLossAmount > 0) {
          stcgGain += l.gainLossAmount;
        } else {
          shortTermLoss += Math.abs(l.gainLossAmount);
        }
      }
    }
    const totalLossPotential = shortTermLoss + longTermLoss;
    const potentialTaxLossShield = Math.round(
      shortTermLoss * EQUITY_STCG_RATE + longTermLoss * EQUITY_LTCG_RATE
    );

    return {
      invested: Math.round(invested),
      currentValue: Math.round(currentValue),
      gain: Math.round(gain),
      ltcgGain: Math.round(ltcgGain),
      stcgGain: Math.round(stcgGain),
      harvestableLtcg: Math.round(harvestableLtcg),
      totalLossPotential: Math.round(totalLossPotential),
      potentialTaxLossShield,
    };
  };

  const stocksSummary = computeAssetTypeSummary(
    lots.filter((l) => l.holdingType === "equity")
  );
  const fundsSummary = computeAssetTypeSummary(
    lots.filter((l) => l.holdingType !== "equity")
  );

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
    stocksSummary,
    fundsSummary,

    currentFyTaxReport,
    allFyTaxReports,
  };
}
