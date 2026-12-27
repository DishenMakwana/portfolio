import { describe, expect, test } from "bun:test";
import {
  calculateIpoStcgTax,
  computeIpoRollForward,
  computeSummaryKpis,
} from "@/helpers/ipo";
import type { CreateIpoInput } from "@/types/ipo";

const input: CreateIpoInput = {
  broker: "Synthetic broker",
  memberName: "Synthetic member",
  ipoName: "Test listing",
  issuePrice: 100,
  allottedQty: 10,
  trades: [],
};

describe("IPO-01/02 tax and roll-forward contracts", () => {
  test("in-hand profit reconciles with the displayed total tax including cess", () => {
    expect(calculateIpoStcgTax(1_000)).toEqual({
      taxableGain: 1_000,
      baseTax: 200,
      cess: 8,
      totalTax: 208,
      inHandProfit: 792,
    });
  });
  test.each([0, -100, -0.01])(
    "does not tax a zero or negative gain of %s",
    (profit) => {
      expect(calculateIpoStcgTax(profit)).toMatchObject({
        taxableGain: 0,
        baseTax: 0,
        cess: 0,
        totalTax: 0,
        inHandProfit: profit,
      });
    }
  );
  test.each([
    [0, "HOLDING"],
    [4, "PARTIAL"],
    [10, "SOLD"],
  ] as const)("classifies %s sold shares", (quantity, status) => {
    const result = computeIpoRollForward({
      ...input,
      trades: quantity ? [{ sellPrice: 150, sellQty: quantity }] : [],
    });
    expect(result.status).toBe(status);
    expect(result.totalInvested).toBe(1_000);
    expect(result.totalSoldQty).toBe(quantity);
    expect(result.grossSellAmount).toBe(quantity * 150);
  });
  test("uses net bank credit to derive charges ahead of supplied charges", () => {
    const result = computeIpoRollForward({
      ...input,
      brokerCharges: 99,
      netBankCredit: 1_480,
      trades: [{ sellQty: 10, sellPrice: 150 }],
    });
    expect(result).toMatchObject({
      brokerCharges: 20,
      netBankCredit: 1_480,
      netProfit: 480,
      returnPct: 48,
    });
  });
  test("uses explicit execution amount, then supplied charges when credit is omitted", () => {
    const result = computeIpoRollForward({
      ...input,
      brokerCharges: 12.34,
      trades: [{ sellQty: 10, sellPrice: 150, sellAmount: 1_510 }],
    });
    expect(result).toMatchObject({
      grossSellAmount: 1_510,
      avgSellPrice: 151,
      netBankCredit: 1_497.66,
      netProfit: 497.66,
    });
  });
  test("empty summaries have finite zero totals", () => {
    expect(computeSummaryKpis([])).toMatchObject({
      totalAllotments: 0,
      totalInvested: 0,
      totalTaxWithCess: 0,
      netInHandProfit: 0,
      postTaxRoiPct: 0,
    });
  });
});
