import type { CagrHoldingInput } from "@/types/alpha";

export function calculatePointToPointCagr(
  purchaseValue: number,
  currentValue: number,
  holdingDays: number
): number | null {
  if (purchaseValue <= 0 || currentValue <= 0 || holdingDays <= 0) {
    return null;
  }

  const absReturn = ((currentValue - purchaseValue) / purchaseValue) * 100;
  let result: number;

  if (holdingDays < 365) {
    result = absReturn;
  } else {
    result =
      (Math.pow(currentValue / purchaseValue, 365 / holdingDays) - 1) * 100;
  }

  return Math.round(result * 100) / 100;
}

export function calculateWeightedPortfolioCagr(
  items: ReadonlyArray<CagrHoldingInput>
): number | null {
  let totalInvested = 0;
  let totalCurrent = 0;
  let weightedDaysSum = 0;

  for (const item of items) {
    if (
      item.purchaseValue <= 0 ||
      item.currentValue <= 0 ||
      item.holdingDays <= 0
    ) {
      continue;
    }
    totalInvested += item.purchaseValue;
    totalCurrent += item.currentValue;
    weightedDaysSum += item.holdingDays * item.purchaseValue;
  }

  if (totalInvested <= 0 || totalCurrent <= 0) {
    return null;
  }

  const weightedDays = Math.round(weightedDaysSum / totalInvested);
  return calculatePointToPointCagr(totalInvested, totalCurrent, weightedDays);
}

export type { CagrHoldingInput } from "@/types/alpha";
