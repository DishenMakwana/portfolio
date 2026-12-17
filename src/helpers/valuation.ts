import { calculateTransactionHoldingDays } from "@/utils/dates";
import {
  calculateTransactionReturns,
  isBuyTransactionType,
  isSellTransactionType,
} from "@/helpers/transactions";
import { cleanFolioNumber } from "@/helpers/schemeNormalize";
import { calculateXIRR } from "@/lib/xirr";
import type { CashFlow } from "@/types/xirr";
import type {
  ValuationData,
  ValuationHoldingItem,
  ValuationMemberGroup,
  ValuationCategoryGroup,
  ValuationSummary,
  ValuationTransactionItem,
  RawDbTransaction,
  OpenLot,
  ValuationRawMemberGroup,
} from "@/types/valuation";

import type { HoldingDetails } from "@/types/portfolio";

function getValuationAssetClass(
  category: string | null | undefined,
  schemeName?: string | null
): string {
  const c = ((category || "") + " " + (schemeName || "")).trim().toLowerCase();
  if (
    c.includes("hybrid") ||
    c.includes("multi asset") ||
    c.includes("equity & debt") ||
    c.includes("balanced") ||
    c.includes("arbitrage") ||
    c.includes("dynamic asset") ||
    c.includes("ulis") ||
    c.includes("unit linked") ||
    c.includes("insurance") ||
    c.includes("ulip")
  ) {
    return "Hybrid";
  }
  if (
    c.includes("debt") ||
    c.includes("liquid") ||
    c.includes("money market") ||
    c.includes("gilt") ||
    c.includes("bond") ||
    c.includes("short duration") ||
    c.includes("ultra short") ||
    c.includes("low duration") ||
    c.includes("overnight") ||
    c.includes("floater") ||
    c.includes("banking & psu") ||
    c.includes("corporate bond")
  ) {
    return "Debt";
  }
  if (c.includes("gold") || c.includes("silver") || c.includes("commodity")) {
    return "Commodity";
  }
  if (
    c.includes("solution") ||
    c.includes("children") ||
    c.includes("retirement")
  ) {
    return "Solution Oriented";
  }
  return "Equity";
}

export function buildValuationData(
  holdings: HoldingDetails[],
  dbTransactions: RawDbTransaction[],
  asOfDate: string,
  reportId: number
): ValuationData {
  const activeHoldings = holdings.filter((h) => (h.balanceUnits || 0) > 0);

  // Group by Member Name
  const membersMap = new Map<string, ValuationRawMemberGroup>();
  const grandCashFlows: CashFlow[] = [];

  // Build grandCashFlows from all transactions strictly matching Overview/actions logic
  for (const t of dbTransactions) {
    const tType = (t.transactionType || t.type || "").toUpperCase().trim();
    if (tType.startsWith("SYSTEMATIC TRANSFER") || tType.startsWith("STP")) {
      continue;
    }
    if (isBuyTransactionType(tType) || isSellTransactionType(tType)) {
      const amt = t.amount || (t.units && t.nav ? t.units * t.nav : 0);
      grandCashFlows.push({
        date: new Date(t.date),
        amount: isBuyTransactionType(tType) ? -Math.abs(amt) : Math.abs(amt),
      });
    }
  }
  const totalValuation = activeHoldings.reduce(
    (acc, h) => acc + (h.currentValue || 0),
    0
  );
  if (totalValuation > 0) {
    grandCashFlows.push({
      date: new Date(asOfDate),
      amount: totalValuation,
    });
  }

  for (const h of activeHoldings) {
    const memberName = h.memberName || "Unknown Member";
    if (!membersMap.has(memberName)) {
      membersMap.set(memberName, {
        memberName,
        memberPan: h.memberPan || null,
        categoryMap: new Map(),
        categoryCashFlowsMap: new Map(),
        memberCashFlows: [],
      });
    }

    const memberEntry = membersMap.get(memberName)!;
    const assetClass = getValuationAssetClass(h.category, h.schemeName);

    if (!memberEntry.categoryMap.has(assetClass)) {
      memberEntry.categoryMap.set(assetClass, []);
      memberEntry.categoryCashFlowsMap.set(assetClass, []);
    }

    // Match transactions strictly for this scheme, member and folio
    const hCleanFolio = cleanFolioNumber(h.folioNo);
    const folioTxs = dbTransactions.filter((t) => {
      if (t.memberId !== h.memberId) return false;
      if (t.schemeId !== h.schemeId) return false;
      const tCleanFolio = cleanFolioNumber(t.folioNo);
      const folioMatch =
        !hCleanFolio ||
        !tCleanFolio ||
        hCleanFolio === tCleanFolio ||
        hCleanFolio.includes(tCleanFolio) ||
        tCleanFolio.includes(hCleanFolio);
      return folioMatch;
    });

    // Sort chronologically ascending to apply FIFO lot matching
    folioTxs.sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    const openLots: OpenLot[] = [];

    for (const t of folioTxs) {
      const units = Math.abs(t.units || 0);
      if (isBuyTransactionType(t.transactionType || t.type)) {
        openLots.push({
          id: t.id,
          date: t.date,
          type: t.type,
          transactionType: t.transactionType,
          remainingUnits: units,
          nav: t.nav || 0,
        });
      } else if (isSellTransactionType(t.transactionType || t.type)) {
        let toDeduct = units;
        for (const lot of openLots) {
          if (lot.remainingUnits <= 0) continue;
          if (lot.remainingUnits <= toDeduct) {
            toDeduct -= lot.remainingUnits;
            lot.remainingUnits = 0;
          } else {
            lot.remainingUnits -= toDeduct;
            toDeduct = 0;
            break;
          }
        }
      }
    }

    const activeLots = openLots.filter((l) => l.remainingUnits > 0.0001);

    const txItems: ValuationTransactionItem[] = activeLots.map((lot) => {
      const units = lot.remainingUnits;
      const purchaseNav = lot.nav;
      const currentNav = h.currentNav || 0;
      const purchaseAmount = units * purchaseNav;
      const currentValue = units * currentNav;
      const gain = currentValue - purchaseAmount;
      const holdingDays = calculateTransactionHoldingDays(lot.date, asOfDate);
      const returns = calculateTransactionReturns(
        purchaseNav,
        currentNav,
        holdingDays
      );

      return {
        id: lot.id,
        date: lot.date,
        type: lot.type,
        transactionType: lot.transactionType,
        units,
        purchaseNav,
        currentNav,
        purchaseAmount,
        currentValue,
        gain,
        holdingDays,
        absReturn: returns.absReturn ?? 0,
        cagr: returns.cagr ?? 0,
        xirr: returns.cagr ?? 0,
      };
    });

    // Sort transactions chronologically descending (latest first) for display
    txItems.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    let purchaseValue = h.purchaseValue || 0;
    let purchaseNav = h.purchaseNav || 0;
    const currentValue = h.currentValue || 0;
    let holdingDays = h.holdingDays || 0;
    let absReturn =
      purchaseValue > 0
        ? ((currentValue - purchaseValue) / purchaseValue) * 100
        : 0;
    let cagr = h.cagr || 0;

    // If exact active lots are available, derive cost-weighted holding days & accurate CAGR
    if (txItems.length > 0) {
      const sumCost = txItems.reduce((acc, t) => acc + t.purchaseAmount, 0);
      const sumCostDays = txItems.reduce(
        (acc, t) => acc + t.purchaseAmount * t.holdingDays,
        0
      );
      if (sumCost > 0) {
        purchaseValue = sumCost;
        holdingDays = Math.round(sumCostDays / sumCost);
        if (h.balanceUnits > 0) {
          purchaseNav = sumCost / h.balanceUnits;
        }
        absReturn = ((currentValue - purchaseValue) / purchaseValue) * 100;
        if (holdingDays > 0 && currentValue > 0) {
          if (holdingDays < 30) {
            cagr = absReturn;
          } else if (holdingDays <= 365) {
            cagr = (absReturn * 365) / holdingDays;
          } else {
            cagr =
              (Math.pow(currentValue / purchaseValue, 365 / holdingDays) - 1) *
              100;
          }
        }
      }
    }

    // Calculate XIRR from transaction cash flows + ending valuation
    const hCashFlows: CashFlow[] = [];
    for (const t of folioTxs) {
      const amt = t.amount || (t.units && t.nav ? t.units * t.nav : 0);
      if (isBuyTransactionType(t.transactionType || t.type)) {
        hCashFlows.push({ date: new Date(t.date), amount: -Math.abs(amt) });
      } else if (isSellTransactionType(t.transactionType || t.type)) {
        hCashFlows.push({ date: new Date(t.date), amount: Math.abs(amt) });
      }
    }
    if (currentValue > 0) {
      hCashFlows.push({ date: new Date(asOfDate), amount: currentValue });
    }

    let xirr = 0;
    if (holdingDays > 0 && holdingDays < 30) {
      xirr = absReturn;
    } else if (hCashFlows.length >= 2) {
      xirr = calculateXIRR(hCashFlows);
    }
    if (!xirr || isNaN(xirr)) {
      xirr = cagr;
    }

    const gain = currentValue - purchaseValue;

    if (hCashFlows.length > 0) {
      memberEntry.memberCashFlows.push(...hCashFlows);
      memberEntry.categoryCashFlowsMap.get(assetClass)!.push(...hCashFlows);
    }

    const holdingItem: ValuationHoldingItem = {
      holdingId: h.id,
      folioNo: h.folioNo,
      schemeName: h.schemeName,
      schemeId: h.schemeId,
      category: h.category,
      assetClass,
      balanceUnits: h.balanceUnits,
      purchaseNav,
      currentNav: h.currentNav,
      purchaseValue,
      currentValue,
      gain,
      holdingDays,
      absReturn,
      cagr,
      xirr,
      transactions: txItems,
    };

    memberEntry.categoryMap.get(assetClass)!.push(holdingItem);
  }

  // Define standard category order
  const assetClassOrder = [
    "Equity",
    "Hybrid",
    "Debt",
    "Solution Oriented",
    "Commodity",
    "Other",
  ];

  const memberGroups: ValuationMemberGroup[] = [];

  let grandPurchaseValue = 0;
  let grandCurrentValue = 0;
  let grandGain = 0;
  let grandWeightedHoldingDaysNum = 0;
  const uniqueSchemes = new Set<string>();
  const uniqueFolios = new Set<string>();

  for (const [, mData] of membersMap.entries()) {
    let mPurchaseValue = 0;
    let mCurrentValue = 0;
    let mGain = 0;
    let mWeightedHoldingDaysNum = 0;

    const categoryGroups: ValuationCategoryGroup[] = [];

    // Sort asset classes
    const sortedAssetClasses = Array.from(mData.categoryMap.keys()).sort(
      (a, b) => {
        const idxA = assetClassOrder.indexOf(a);
        const idxB = assetClassOrder.indexOf(b);
        return (idxA >= 0 ? idxA : 999) - (idxB >= 0 ? idxB : 999);
      }
    );

    for (const aClass of sortedAssetClasses) {
      const hList = mData.categoryMap.get(aClass)!;
      // Sort holdings alphabetically by schemeName
      hList.sort((a, b) => a.schemeName.localeCompare(b.schemeName));

      let catPurchaseValue = 0;
      let catCurrentValue = 0;
      let catGain = 0;
      let catWeightedHoldingDaysNum = 0;

      for (const h of hList) {
        catPurchaseValue += h.purchaseValue;
        catCurrentValue += h.currentValue;
        catGain += h.gain;
        catWeightedHoldingDaysNum += h.holdingDays * h.purchaseValue;

        uniqueSchemes.add(h.schemeName);
        uniqueFolios.add(h.folioNo);
      }

      const catAbsReturnPct =
        catPurchaseValue > 0 ? (catGain / catPurchaseValue) * 100 : 0;
      const catWeightedHoldingDays =
        catPurchaseValue > 0
          ? Math.round(catWeightedHoldingDaysNum / catPurchaseValue)
          : 0;

      let catCagrPct = 0;
      if (
        catWeightedHoldingDays > 0 &&
        catPurchaseValue > 0 &&
        catCurrentValue > 0
      ) {
        if (catWeightedHoldingDays < 30) {
          catCagrPct = catAbsReturnPct;
        } else if (catWeightedHoldingDays <= 365) {
          catCagrPct = (catAbsReturnPct * 365) / catWeightedHoldingDays;
        } else {
          catCagrPct =
            (Math.pow(
              catCurrentValue / catPurchaseValue,
              365 / catWeightedHoldingDays
            ) -
              1) *
            100;
        }
      }

      // Compute true Category XIRR from transaction cash flows
      const catCashFlows = mData.categoryCashFlowsMap.get(aClass) || [];
      let catXirrPct = 0;
      if (catWeightedHoldingDays > 0 && catWeightedHoldingDays < 30) {
        catXirrPct = catAbsReturnPct;
      } else if (catCashFlows.length >= 2) {
        catXirrPct = calculateXIRR(catCashFlows);
      }
      if (!catXirrPct || isNaN(catXirrPct)) {
        catXirrPct =
          catPurchaseValue > 0
            ? hList.reduce((acc, h) => acc + h.xirr * h.purchaseValue, 0) /
              catPurchaseValue
            : 0;
      }

      categoryGroups.push({
        assetClass: aClass,
        holdings: hList,
        totalPurchaseValue: catPurchaseValue,
        totalCurrentValue: catCurrentValue,
        totalGain: catGain,
        weightedHoldingDays: catWeightedHoldingDays,
        absReturnPct: catAbsReturnPct,
        cagrPct: catCagrPct,
        xirrPct: catXirrPct,
      });

      mPurchaseValue += catPurchaseValue;
      mCurrentValue += catCurrentValue;
      mGain += catGain;
      mWeightedHoldingDaysNum += catWeightedHoldingDaysNum;
    }

    const mAbsReturnPct =
      mPurchaseValue > 0 ? (mGain / mPurchaseValue) * 100 : 0;
    const mWeightedHoldingDays =
      mPurchaseValue > 0
        ? Math.round(mWeightedHoldingDaysNum / mPurchaseValue)
        : 0;

    let mCagrPct = 0;
    if (mWeightedHoldingDays > 0 && mPurchaseValue > 0 && mCurrentValue > 0) {
      if (mWeightedHoldingDays < 30) {
        mCagrPct = mAbsReturnPct;
      } else if (mWeightedHoldingDays <= 365) {
        mCagrPct = (mAbsReturnPct * 365) / mWeightedHoldingDays;
      } else {
        mCagrPct =
          (Math.pow(
            mCurrentValue / mPurchaseValue,
            365 / mWeightedHoldingDays
          ) -
            1) *
          100;
      }
    }

    // Compute true Member XIRR from transaction cash flows
    let mXirrPct = 0;
    if (mWeightedHoldingDays > 0 && mWeightedHoldingDays < 30) {
      mXirrPct = mAbsReturnPct;
    } else if (mData.memberCashFlows.length >= 2) {
      mXirrPct = calculateXIRR(mData.memberCashFlows);
    }
    if (!mXirrPct || isNaN(mXirrPct)) {
      mXirrPct =
        mPurchaseValue > 0
          ? categoryGroups.reduce(
              (acc, cat) => acc + cat.xirrPct * cat.totalPurchaseValue,
              0
            ) / mPurchaseValue
          : 0;
    }

    memberGroups.push({
      memberName: mData.memberName,
      memberPan: mData.memberPan,
      categories: categoryGroups,
      totalPurchaseValue: mPurchaseValue,
      totalCurrentValue: mCurrentValue,
      totalGain: mGain,
      weightedHoldingDays: mWeightedHoldingDays,
      absReturnPct: mAbsReturnPct,
      cagrPct: mCagrPct,
      xirrPct: mXirrPct,
    });

    grandPurchaseValue += mPurchaseValue;
    grandCurrentValue += mCurrentValue;
    grandGain += mGain;
    grandWeightedHoldingDaysNum += mWeightedHoldingDaysNum;
  }

  // Sort member groups alphabetically by member name
  memberGroups.sort((a, b) => a.memberName.localeCompare(b.memberName));

  const grandAbsReturnPct =
    grandPurchaseValue > 0 ? (grandGain / grandPurchaseValue) * 100 : 0;
  const grandWeightedHoldingDays =
    grandPurchaseValue > 0
      ? Math.round(grandWeightedHoldingDaysNum / grandPurchaseValue)
      : 0;

  let grandCagrPct = 0;
  if (
    grandWeightedHoldingDays > 0 &&
    grandPurchaseValue > 0 &&
    grandCurrentValue > 0
  ) {
    if (grandWeightedHoldingDays < 30) {
      grandCagrPct = grandAbsReturnPct;
    } else if (grandWeightedHoldingDays <= 365) {
      grandCagrPct = (grandAbsReturnPct * 365) / grandWeightedHoldingDays;
    } else {
      grandCagrPct =
        (Math.pow(
          grandCurrentValue / grandPurchaseValue,
          365 / grandWeightedHoldingDays
        ) -
          1) *
        100;
    }
  }

  // Compute Grand Total XIRR matching Overview logic (all portfolio transactions cash flows)
  let grandXirrPct = 0;
  if (grandWeightedHoldingDays > 0 && grandWeightedHoldingDays < 30) {
    grandXirrPct = grandAbsReturnPct;
  } else if (grandCashFlows.length >= 2) {
    grandXirrPct = calculateXIRR(grandCashFlows);
  }
  if (!grandXirrPct || isNaN(grandXirrPct)) {
    grandXirrPct =
      grandPurchaseValue > 0
        ? memberGroups.reduce(
            (acc, m) => acc + m.xirrPct * m.totalPurchaseValue,
            0
          ) / grandPurchaseValue
        : 0;
  }

  const summary: ValuationSummary = {
    totalPurchaseValue: grandPurchaseValue,
    totalCurrentValue: grandCurrentValue,
    totalGain: grandGain,
    weightedHoldingDays: grandWeightedHoldingDays,
    absReturnPct: grandAbsReturnPct,
    cagrPct: grandCagrPct,
    xirrPct: grandXirrPct,
    memberCount: memberGroups.length,
    schemeCount: uniqueSchemes.size,
    folioCount: uniqueFolios.size,
  };

  return {
    members: memberGroups,
    summary,
    asOfDate,
    reportId,
  };
}
