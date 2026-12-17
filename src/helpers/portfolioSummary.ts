import { cleanFolioNumber } from "@/helpers/schemeNormalize";
import { calculateXIRR } from "@/lib/xirr";
import { getGrossAmount } from "@/helpers/financial-year";
import { calculateTransactionHoldingDays } from "@/utils/dates";
import { calculateTransactionReturns } from "@/helpers/transactions";
import type { CashFlow } from "@/types/xirr";
import type {
  PortfolioSummaryData,
  SummaryCategoryGroup,
  SummaryHoldingItem,
  SummaryLotItem,
  SummaryMemberGroup,
  SummaryTransactionItem,
  PortfolioSummaryTotals,
  FilteredPortfolioSummaryTotals,
  RawSummaryDbTransaction,
  RawSummaryDbMember,
  SummaryRawMemberGroup,
} from "@/types/summary";
import type { HoldingDetails } from "@/types/portfolio";
import type { ReportRef } from "@/types/upload-tracker";

function getSummaryAssetClass(
  category: string | null | undefined,
  schemeName?: string | null
): string {
  const c = ((category || "") + " " + (schemeName || "")).trim().toLowerCase();

  // 1. Liquid and Ultra Short / Cash Equivalents
  if (
    c.includes("liquid") ||
    c.includes("ultra short") ||
    c.includes("overnight") ||
    c.includes("money market") ||
    c.includes("savings fund") ||
    c.includes("low duration")
  ) {
    return "Liquid and Ultra Short";
  }

  // 2. Hybrid / Multi Asset / Balanced / ULIP / ULIS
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

  // 3. Debt / Fixed Income
  if (
    c.includes("debt") ||
    c.includes("credit risk") ||
    c.includes("medium term") ||
    c.includes("short term") ||
    c.includes("short duration") ||
    c.includes("gilt") ||
    c.includes("bond") ||
    c.includes("floater") ||
    c.includes("banking & psu") ||
    c.includes("corporate bond")
  ) {
    return "Debt";
  }

  // 4. Commodities
  if (c.includes("gold") || c.includes("silver") || c.includes("commodity")) {
    return "Commodity";
  }

  // 5. Solution Oriented
  if (
    c.includes("solution") ||
    c.includes("children") ||
    c.includes("retirement")
  ) {
    return "Solution Oriented";
  }

  return "Equity";
}

/**
 * Builds the complete Portfolio Summary dataset including:
 * - Active holdings
 * - Fully sold / redeemed funds
 * - Deceased and active members
 * - 10-column financial ledger (Purchase, SwitchIn, Redemption, SwitchOut, CurrentValue, RealizedGain, UnrealizedGain, XIRR)
 */
export function buildPortfolioSummaryData(
  holdings: HoldingDetails[],
  rawTransactions: RawSummaryDbTransaction[],
  allMembers: RawSummaryDbMember[],
  asOfDate: string,
  reportId: number,
  reportsList: ReportRef[]
): PortfolioSummaryData {
  // 1. Group active holdings by key: `memberId_schemeId_folioNo`
  const activeHoldingsByKey = new Map<string, HoldingDetails>();
  for (const h of holdings) {
    const cleanFolio = cleanFolioNumber(h.folioNo || "");
    const key = `${h.memberId}_${h.schemeId}_${cleanFolio}`;
    activeHoldingsByKey.set(key, h);
  }

  // 2. Group all transactions by key: `memberId_schemeId_folioNo`
  const txsByHoldingKey = new Map<string, RawSummaryDbTransaction[]>();
  for (const tx of rawTransactions) {
    if (!tx.memberId || !tx.schemeId) continue;
    const cleanFolio = cleanFolioNumber(tx.folioNo || "");
    const key = `${tx.memberId}_${tx.schemeId}_${cleanFolio}`;
    const list = txsByHoldingKey.get(key) || [];
    list.push(tx);
    txsByHoldingKey.set(key, list);
  }

  // Collect all unique keys from active holdings + transaction history
  const allHoldingKeys = new Set<string>([
    ...activeHoldingsByKey.keys(),
    ...txsByHoldingKey.keys(),
  ]);

  // 3. Process each unique holding
  const processedHoldings: SummaryHoldingItem[] = [];

  for (const key of allHoldingKeys) {
    const activeHolding = activeHoldingsByKey.get(key);
    const txList = (txsByHoldingKey.get(key) || []).sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    const firstTx = txList[0];
    const memberId = activeHolding?.memberId || firstTx?.memberId || 0;
    const schemeId = activeHolding?.schemeId || firstTx?.schemeId || 0;
    const memberName =
      activeHolding?.memberName || firstTx?.memberName || "Family Member";
    const memberPan = activeHolding?.memberPan || firstTx?.memberPan || null;
    const schemeName = activeHolding?.schemeName || firstTx?.schemeName || "";
    const schemeCategory =
      activeHolding?.category || firstTx?.schemeCategory || "Equity";
    const folioNo =
      cleanFolioNumber(activeHolding?.folioNo || "") ||
      cleanFolioNumber(firstTx?.folioNo || "");

    const assetClass = getSummaryAssetClass(schemeCategory, schemeName);

    // Calculate Inflows & Outflows
    let purchaseAmount = 0;
    let switchInAmount = 0;
    let redemptionAmount = 0;
    let switchOutAmount = 0;

    const mappedTransactions: SummaryTransactionItem[] = [];
    const cashFlows: CashFlow[] = [];

    // FIFO Lots queue for tracking unit cost basis
    const buyLots: {
      id: number;
      units: number;
      nav: number;
      amount: number;
      date: string;
      type: string;
      transactionType: string;
      isSwitchIn: boolean;
    }[] = [];

    const realizedLots: SummaryLotItem[] = [];
    let totalSoldCostBasis = 0;

    for (const tx of txList) {
      const txTypeNorm = (tx.transactionType || tx.type || "")
        .trim()
        .toLowerCase();
      const isSwitchIn =
        txTypeNorm.includes("switch in") ||
        txTypeNorm.includes("switch-in") ||
        txTypeNorm.includes("switchin") ||
        txTypeNorm.includes("stp in") ||
        txTypeNorm.includes("stp-in") ||
        txTypeNorm.includes("transfer in") ||
        txTypeNorm.includes("transfer-in") ||
        txTypeNorm.includes("systematic transfer in");
      const isSwitchOut =
        txTypeNorm.includes("switch out") ||
        txTypeNorm.includes("switch-out") ||
        txTypeNorm.includes("switchout") ||
        txTypeNorm.includes("stp out") ||
        txTypeNorm.includes("stp-out") ||
        txTypeNorm.includes("transfer out") ||
        txTypeNorm.includes("transfer-out") ||
        txTypeNorm.includes("systematic transfer out");
      const isRedemption =
        !isSwitchOut &&
        (tx.type === "SELL" ||
          txTypeNorm.includes("redemption") ||
          txTypeNorm.includes("repurchase") ||
          txTypeNorm.includes("sell"));

      const rawAmt = Math.abs(tx.amount || 0);
      const isBuy = tx.type === "BUY";
      const amt = getGrossAmount(rawAmt, tx.date, isBuy);
      const units = Math.abs(tx.units || 0);
      const nav = Math.abs(tx.nav || 0);

      mappedTransactions.push({
        id: tx.id,
        date: tx.date,
        type: tx.type,
        transactionType: tx.transactionType || tx.type,
        units,
        nav,
        amount: amt,
      });

      if (tx.type === "BUY") {
        if (isSwitchIn) {
          switchInAmount += amt;
        } else {
          purchaseAmount += amt;
        }

        buyLots.push({
          id: tx.id,
          units,
          nav,
          amount: amt,
          date: tx.date,
          type: tx.type,
          transactionType: tx.transactionType || tx.type,
          isSwitchIn,
        });

        // Negative cashflow for XIRR
        cashFlows.push({ date: new Date(tx.date), amount: -amt });
      } else if (tx.type === "SELL") {
        if (isSwitchOut) {
          switchOutAmount += amt;
        } else if (isRedemption) {
          redemptionAmount += amt;
        } else {
          redemptionAmount += amt;
        }

        // Positive cashflow for XIRR
        cashFlows.push({ date: new Date(tx.date), amount: amt });

        // FIFO matching to determine cost of sold units
        let remainingSellUnits = units;
        const sellNav = nav > 0 ? nav : units > 0 ? amt / units : 0;
        const sellDate = tx.date;
        const sellAmt = amt;

        while (remainingSellUnits > 0.0001 && buyLots.length > 0) {
          const earliestLot = buyLots[0];
          const matchedUnits = Math.min(earliestLot.units, remainingSellUnits);
          const unitCost =
            earliestLot.units > 0
              ? earliestLot.amount / earliestLot.units
              : earliestLot.nav;
          const matchedCost = matchedUnits * unitCost;
          const matchedSellAmt =
            units > 0
              ? (matchedUnits / units) * sellAmt
              : matchedUnits * sellNav;
          const matchedGain = matchedSellAmt - matchedCost;
          const holdingDays = calculateTransactionHoldingDays(
            earliestLot.date,
            sellDate
          );
          const absReturn =
            matchedCost > 0
              ? ((matchedSellAmt - matchedCost) / matchedCost) * 100
              : 0;

          let cagr = 0;
          if (holdingDays > 0 && matchedCost > 0 && matchedSellAmt > 0) {
            if (holdingDays < 30) {
              cagr = absReturn;
            } else if (holdingDays <= 365) {
              cagr = (absReturn * 365) / holdingDays;
            } else {
              cagr =
                (Math.pow(matchedSellAmt / matchedCost, 365 / holdingDays) -
                  1) *
                100;
            }
          }

          let lotXirr = Math.round(cagr * 100) / 100;
          if (holdingDays >= 30 && matchedCost > 0 && matchedSellAmt > 0) {
            const cf: CashFlow[] = [
              { date: new Date(earliestLot.date), amount: -matchedCost },
              { date: new Date(sellDate), amount: matchedSellAmt },
            ];
            const calc = calculateXIRR(cf);
            if (
              calc !== null &&
              !isNaN(calc) &&
              isFinite(calc) &&
              calc > -100 &&
              calc < 10000
            ) {
              lotXirr = Math.round(calc * 100) / 100;
            }
          }

          realizedLots.push({
            id: tx.id,
            date: earliestLot.date,
            sellDate,
            type: tx.type,
            transactionType: `${
              earliestLot.transactionType || earliestLot.type
            } → ${tx.transactionType || tx.type}`,
            units: Math.round(matchedUnits * 1000) / 1000,
            purchaseNav: Math.round(earliestLot.nav * 10000) / 10000,
            currentNav: Math.round(earliestLot.nav * 10000) / 10000,
            sellNav: Math.round(sellNav * 10000) / 10000,
            purchaseAmount: Math.round(matchedCost),
            currentValue: 0,
            redemptionAmount: Math.round(matchedSellAmt),
            gain: Math.round(matchedGain),
            holdingDays,
            absReturn: Math.round(absReturn * 100) / 100,
            cagr: Math.round(cagr * 100) / 100,
            xirr: lotXirr,
            isRealized: true,
          });

          totalSoldCostBasis += matchedCost;
          remainingSellUnits -= matchedUnits;
          earliestLot.units -= matchedUnits;
          earliestLot.amount -= matchedCost;
          if (earliestLot.units <= 0.0001) {
            buyLots.shift();
          }
        }
      }
    }

    // Active Holding Values
    const isZeroBalance =
      !activeHolding ||
      (activeHolding.balanceUnits ?? 0) <= 0.0001 ||
      (activeHolding.currentValue ?? 0) <= 0;

    const currentValue = isZeroBalance ? 0 : activeHolding.currentValue;
    const balanceUnits = isZeroBalance ? 0 : (activeHolding.balanceUnits ?? 0);
    const isSold =
      isZeroBalance && (redemptionAmount > 0 || switchOutAmount > 0);

    // If active, add closing valuation as of report date for XIRR
    if (currentValue > 0 && asOfDate) {
      cashFlows.push({ date: new Date(asOfDate), amount: currentValue });
    }

    // Realized Gain = Total Outflows (Redemption + Switch Out) - Cost Basis of Sold Units
    const totalOutflows = redemptionAmount + switchOutAmount;
    let realizedGain = 0;
    if (totalOutflows > 0) {
      if (totalSoldCostBasis > 0) {
        realizedGain = Math.round(totalOutflows - totalSoldCostBasis);
      } else {
        // Fallback: If no buy lots recorded in transactions, difference vs purchase/switch-in
        const totalInflows = purchaseAmount + switchInAmount;
        if (isZeroBalance && totalInflows > 0) {
          realizedGain = Math.round(totalOutflows - totalInflows);
        }
      }
    }

    // Unrealized Gain = Current Value - Remaining Cost of Active Units
    let unrealizedGain = 0;
    if (currentValue > 0) {
      if (activeHolding && activeHolding.gain !== undefined) {
        unrealizedGain = Math.round(activeHolding.gain);
      } else {
        const remainingCost = buyLots.reduce((acc, lot) => acc + lot.amount, 0);
        unrealizedGain = Math.round(
          currentValue -
            (remainingCost > 0
              ? remainingCost
              : purchaseAmount + switchInAmount)
        );
      }
    }

    const totalGain = realizedGain + unrealizedGain;

    // Calculate XIRR via Newton-Raphson
    let holdingXirr = 0;
    if (cashFlows.length >= 2) {
      const calculated = calculateXIRR(cashFlows);
      if (
        calculated !== null &&
        !isNaN(calculated) &&
        isFinite(calculated) &&
        calculated > -100 &&
        calculated < 10000
      ) {
        holdingXirr = Math.round(calculated * 100) / 100;
      }
    }

    // Fallback XIRR if calculation fails: use active holding's CAGR/AbsReturn
    if (holdingXirr === 0 && activeHolding && activeHolding.cagr) {
      holdingXirr = activeHolding.cagr;
    }

    // If holding had no transactions table data (fallback to snapshot holdings)
    if (
      purchaseAmount === 0 &&
      switchInAmount === 0 &&
      redemptionAmount === 0 &&
      switchOutAmount === 0 &&
      activeHolding
    ) {
      purchaseAmount = Math.round(activeHolding.purchaseValue);
      unrealizedGain = Math.round(activeHolding.gain);
    }

    // Active Lots Calculation
    const activeLots: SummaryLotItem[] = [];
    if (currentValue > 0 && balanceUnits > 0) {
      const holdingCurrentNav =
        activeHolding?.currentNav || currentValue / balanceUnits;
      for (const lot of buyLots) {
        if (lot.units <= 0.0001) continue;
        const lotCost = lot.amount;
        const lotVal = lot.units * holdingCurrentNav;
        const lotGain = lotVal - lotCost;
        const holdingDays = calculateTransactionHoldingDays(lot.date, asOfDate);
        const returns = calculateTransactionReturns(
          lot.nav,
          holdingCurrentNav,
          holdingDays,
          true
        );
        const absReturn =
          returns.absReturn ??
          (lotCost > 0 ? ((lotVal - lotCost) / lotCost) * 100 : 0);
        const cagr = returns.cagr ?? 0;

        let lotXirr = cagr;
        if (holdingDays >= 30 && lotCost > 0 && lotVal > 0) {
          const cf: CashFlow[] = [
            { date: new Date(lot.date), amount: -lotCost },
            {
              date: new Date(
                asOfDate || new Date().toISOString().split("T")[0]
              ),
              amount: lotVal,
            },
          ];
          const calc = calculateXIRR(cf);
          if (
            calc !== null &&
            !isNaN(calc) &&
            isFinite(calc) &&
            calc > -100 &&
            calc < 10000
          ) {
            lotXirr = Math.round(calc * 100) / 100;
          }
        }

        activeLots.push({
          id: lot.id,
          date: lot.date,
          type: lot.type,
          transactionType: lot.transactionType,
          units: Math.round(lot.units * 1000) / 1000,
          purchaseNav: Math.round(lot.nav * 10000) / 10000,
          currentNav: Math.round(holdingCurrentNav * 10000) / 10000,
          purchaseAmount: Math.round(lotCost),
          currentValue: Math.round(lotVal),
          gain: Math.round(lotGain),
          holdingDays,
          absReturn: Math.round(absReturn * 100) / 100,
          cagr: Math.round(cagr * 100) / 100,
          xirr: lotXirr,
          isRealized: false,
        });
      }
    }

    // Sort active lots by date descending (latest first)
    activeLots.sort(
      (a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime() || b.id - a.id
    );
    // Sort realized lots by sellDate descending (latest first)
    realizedLots.sort(
      (a, b) =>
        new Date(b.sellDate || b.date).getTime() -
          new Date(a.sellDate || a.date).getTime() || b.id - a.id
    );

    const costBasis = purchaseAmount + switchInAmount;
    let holdingAbsReturn = costBasis > 0 ? (totalGain / costBasis) * 100 : 0;
    if (holdingAbsReturn === 0 && activeHolding?.absoluteReturn) {
      holdingAbsReturn = activeHolding.absoluteReturn;
    }

    processedHoldings.push({
      holdingId: activeHolding?.id || Math.abs(firstTx?.id || 0),
      memberId,
      memberName,
      memberPan,
      schemeId,
      schemeName,
      assetClass,
      folioNo,
      purchaseAmount: Math.round(purchaseAmount),
      switchInAmount: Math.round(switchInAmount),
      redemptionAmount: Math.round(redemptionAmount),
      switchOutAmount: Math.round(switchOutAmount),
      currentValue: Math.round(currentValue),
      realizedGain: Math.round(realizedGain),
      unrealizedGain: Math.round(unrealizedGain),
      totalGain: Math.round(totalGain),
      xirr: holdingXirr,
      absReturn: Math.round(holdingAbsReturn * 100) / 100,
      balanceUnits,
      isSold,
      isZeroBalance,
      transactions: mappedTransactions
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id),
      activeLots,
      realizedLots,
    });
  }

  // 4. Group by Member -> Asset Class
  const memberMap = new Map<string, SummaryRawMemberGroup>();

  // Initialize all known family members (to preserve members with 0 balance / deceased)
  for (const m of allMembers) {
    const isDeceased =
      m.accountStatus?.toUpperCase() === "DECEASED" ||
      m.name === "SHAILESH RAMJIBHAI MAKWANA";
    memberMap.set(m.name, {
      memberId: m.id,
      memberName: m.name,
      memberPan: m.pan,
      isDeceased,
      holdings: [],
    });
  }

  for (const h of processedHoldings) {
    const existing = memberMap.get(h.memberName);
    if (existing) {
      existing.holdings.push(h);
      if (!existing.memberPan && h.memberPan) {
        existing.memberPan = h.memberPan;
      }
    } else {
      memberMap.set(h.memberName, {
        memberId: h.memberId,
        memberName: h.memberName,
        memberPan: h.memberPan,
        isDeceased: h.memberName === "SHAILESH RAMJIBHAI MAKWANA",
        holdings: [h],
      });
    }
  }

  const desiredAssetClassOrder = [
    "Equity",
    "Hybrid",
    "Debt",
    "Liquid and Ultra Short",
    "Commodity",
    "Solution Oriented",
    "Other",
  ];

  const memberGroups: SummaryMemberGroup[] = [];

  let grandPurchase = 0;
  let grandSwitchIn = 0;
  let grandRedemption = 0;
  let grandSwitchOut = 0;
  let grandCurrentValue = 0;
  let grandRealizedGain = 0;
  let grandUnrealizedGain = 0;
  let grandTotalGain = 0;
  const uniqueFolioSet = new Set<string>();
  const uniqueSchemeSet = new Set<number>();

  for (const member of memberMap.values()) {
    if (member.holdings.length === 0) continue;

    // Group holdings by Asset Class
    const catMap = new Map<string, SummaryHoldingItem[]>();
    for (const h of member.holdings) {
      const list = catMap.get(h.assetClass) || [];
      list.push(h);
      catMap.set(h.assetClass, list);

      uniqueFolioSet.add(`${member.memberName}_${h.folioNo}_${h.schemeId}`);
      uniqueSchemeSet.add(h.schemeId);
    }

    const categories: SummaryCategoryGroup[] = [];

    let mPurchase = 0;
    let mSwitchIn = 0;
    let mRedemption = 0;
    let mSwitchOut = 0;
    let mCurrentValue = 0;
    let mRealizedGain = 0;
    let mUnrealizedGain = 0;
    let mTotalGain = 0;

    // Sort categories according to desired standard order
    const sortedCatKeys = Array.from(catMap.keys()).sort((a, b) => {
      const idxA = desiredAssetClassOrder.indexOf(a);
      const idxB = desiredAssetClassOrder.indexOf(b);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });

    for (const assetClass of sortedCatKeys) {
      const catHoldings = (catMap.get(assetClass) || []).sort((a, b) =>
        a.schemeName.localeCompare(b.schemeName)
      );

      const catPurchase = catHoldings.reduce(
        (acc, h) => acc + h.purchaseAmount,
        0
      );
      const catSwitchIn = catHoldings.reduce(
        (acc, h) => acc + h.switchInAmount,
        0
      );
      const catRedemption = catHoldings.reduce(
        (acc, h) => acc + h.redemptionAmount,
        0
      );
      const catSwitchOut = catHoldings.reduce(
        (acc, h) => acc + h.switchOutAmount,
        0
      );
      const catCurrentValue = catHoldings.reduce(
        (acc, h) => acc + h.currentValue,
        0
      );
      const catRealizedGain = catHoldings.reduce(
        (acc, h) => acc + h.realizedGain,
        0
      );
      const catUnrealizedGain = catHoldings.reduce(
        (acc, h) => acc + h.unrealizedGain,
        0
      );
      const catTotalGain = catRealizedGain + catUnrealizedGain;

      // Category True Cashflow XIRR
      const catCashFlows: CashFlow[] = [];
      for (const h of catHoldings) {
        for (const tx of h.transactions) {
          const isBuy = tx.type === "BUY";
          catCashFlows.push({
            date: new Date(tx.date),
            amount: isBuy ? -Math.abs(tx.amount) : Math.abs(tx.amount),
          });
        }
      }
      if (catCurrentValue > 0 && asOfDate) {
        catCashFlows.push({
          date: new Date(asOfDate),
          amount: catCurrentValue,
        });
      }
      const catXirrPct =
        catCashFlows.length > 1 ? calculateXIRR(catCashFlows) : 0;

      const catTotalCost = catPurchase + catSwitchIn;
      const catAbsReturnPct =
        catTotalCost > 0
          ? Math.round((catTotalGain / catTotalCost) * 100 * 100) / 100
          : 0;

      categories.push({
        assetClass,
        holdings: catHoldings,
        totalPurchase: catPurchase,
        totalSwitchIn: catSwitchIn,
        totalRedemption: catRedemption,
        totalSwitchOut: catSwitchOut,
        totalCurrentValue: catCurrentValue,
        totalRealizedGain: catRealizedGain,
        totalUnrealizedGain: catUnrealizedGain,
        totalGain: catTotalGain,
        xirrPct: catXirrPct,
        absReturnPct: catAbsReturnPct,
      });

      mPurchase += catPurchase;
      mSwitchIn += catSwitchIn;
      mRedemption += catRedemption;
      mSwitchOut += catSwitchOut;
      mCurrentValue += catCurrentValue;
      mRealizedGain += catRealizedGain;
      mUnrealizedGain += catUnrealizedGain;
      mTotalGain += catTotalGain;
    }

    // Member True Cashflow XIRR
    const mCashFlows: CashFlow[] = [];
    for (const cat of categories) {
      for (const h of cat.holdings) {
        for (const tx of h.transactions) {
          const isBuy = tx.type === "BUY";
          mCashFlows.push({
            date: new Date(tx.date),
            amount: isBuy ? -Math.abs(tx.amount) : Math.abs(tx.amount),
          });
        }
      }
    }
    if (mCurrentValue > 0 && asOfDate) {
      mCashFlows.push({ date: new Date(asOfDate), amount: mCurrentValue });
    }
    const mXirrPct = mCashFlows.length > 1 ? calculateXIRR(mCashFlows) : 0;
    const mTotalCost = mPurchase + mSwitchIn;
    const mAbsReturnPct =
      mTotalCost > 0
        ? Math.round((mTotalGain / mTotalCost) * 100 * 100) / 100
        : 0;

    memberGroups.push({
      memberId: member.memberId,
      memberName: member.memberName,
      memberPan: member.memberPan,
      isDeceased: member.isDeceased,
      categories,
      totalPurchase: mPurchase,
      totalSwitchIn: mSwitchIn,
      totalRedemption: mRedemption,
      totalSwitchOut: mSwitchOut,
      totalCurrentValue: mCurrentValue,
      totalRealizedGain: mRealizedGain,
      totalUnrealizedGain: mUnrealizedGain,
      totalGain: mTotalGain,
      xirrPct: mXirrPct,
      absReturnPct: mAbsReturnPct,
    });

    grandPurchase += mPurchase;
    grandSwitchIn += mSwitchIn;
    grandRedemption += mRedemption;
    grandSwitchOut += mSwitchOut;
    grandCurrentValue += mCurrentValue;
    grandRealizedGain += mRealizedGain;
    grandUnrealizedGain += mUnrealizedGain;
    grandTotalGain += mTotalGain;
  }

  // Sort members in ascending order of name (A-Z)
  memberGroups.sort((a, b) => a.memberName.localeCompare(b.memberName));

  // Grand Total True Cashflow XIRR
  const grandCashFlows: CashFlow[] = [];
  for (const m of memberGroups) {
    for (const cat of m.categories) {
      for (const h of cat.holdings) {
        for (const tx of h.transactions) {
          const isBuy = tx.type === "BUY";
          grandCashFlows.push({
            date: new Date(tx.date),
            amount: isBuy ? -Math.abs(tx.amount) : Math.abs(tx.amount),
          });
        }
      }
    }
  }
  if (grandCurrentValue > 0 && asOfDate) {
    grandCashFlows.push({
      date: new Date(asOfDate),
      amount: grandCurrentValue,
    });
  }
  const grandXirrPct =
    grandCashFlows.length > 1 ? calculateXIRR(grandCashFlows) : 0;

  const grandTotalCost = grandPurchase + grandSwitchIn;
  const grandAbsReturnPct =
    grandTotalCost > 0
      ? Math.round((grandTotalGain / grandTotalCost) * 100 * 100) / 100
      : 0;

  const summary: PortfolioSummaryTotals = {
    totalPurchase: grandPurchase,
    totalSwitchIn: grandSwitchIn,
    totalRedemption: grandRedemption,
    totalSwitchOut: grandSwitchOut,
    totalCurrentValue: grandCurrentValue,
    totalRealizedGain: grandRealizedGain,
    totalUnrealizedGain: grandUnrealizedGain,
    totalGain: grandTotalGain,
    xirrPct: grandXirrPct,
    absReturnPct: grandAbsReturnPct,
    memberCount: memberGroups.length,
    schemeCount: uniqueSchemeSet.size,
    folioCount: uniqueFolioSet.size,
  };

  const selectedReport = reportsList.find((r) => r.id === reportId);

  return {
    members: memberGroups,
    summary,
    asOfDate,
    reportId,
    reportsList,
    selectedReport,
  };
}

/**
 * Calculate totals and XIRR across a filtered subset of member groups
 */
export function calculateFilteredSummaryTotals(
  filteredMembers: SummaryMemberGroup[],
  defaultSummary: PortfolioSummaryTotals,
  asOfDate: string,
  isFiltered: boolean
): FilteredPortfolioSummaryTotals {
  let totalPurchase = 0;
  let totalSwitchIn = 0;
  let totalRedemption = 0;
  let totalSwitchOut = 0;
  let totalCurrent = 0;
  let totalRealized = 0;
  let totalUnrealized = 0;
  let folioCount = 0;

  for (const m of filteredMembers) {
    for (const cat of m.categories) {
      for (const h of cat.holdings) {
        totalPurchase += h.purchaseAmount;
        totalSwitchIn += h.switchInAmount;
        totalRedemption += h.redemptionAmount;
        totalSwitchOut += h.switchOutAmount;
        totalCurrent += h.currentValue;
        totalRealized += h.realizedGain;
        totalUnrealized += h.unrealizedGain;
        folioCount += 1;
      }
    }
  }

  const totalGain = totalRealized + totalUnrealized;
  const totalCost = totalPurchase + totalSwitchIn;
  const absReturnPct =
    totalCost > 0 ? Math.round((totalGain / totalCost) * 100 * 100) / 100 : 0;

  let xirrPct = defaultSummary.xirrPct;
  if (isFiltered) {
    const flows: CashFlow[] = [];
    for (const m of filteredMembers) {
      for (const cat of m.categories) {
        for (const h of cat.holdings) {
          for (const tx of h.transactions) {
            const isBuy = tx.type === "BUY";
            flows.push({
              date: new Date(tx.date),
              amount: isBuy ? -Math.abs(tx.amount) : Math.abs(tx.amount),
            });
          }
        }
      }
    }
    if (totalCurrent > 0 && asOfDate) {
      flows.push({ date: new Date(asOfDate), amount: totalCurrent });
    }
    xirrPct = flows.length > 1 ? calculateXIRR(flows) : 0;
  }

  return {
    totalPurchase,
    totalSwitchIn,
    totalRedemption,
    totalSwitchOut,
    totalCurrent,
    totalRealized,
    totalUnrealized,
    totalGain,
    xirrPct,
    absReturnPct,
    folioCount,
  };
}
