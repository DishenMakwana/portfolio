import { describe, expect, test } from "bun:test";
import {
  EQUITY_LTCG_EXEMPTION_INR,
  EQUITY_LTCG_RATE,
  EQUITY_STCG_RATE,
  HEALTH_EDUCATION_CESS_RATE,
  formatExemptionLakhsLabel,
} from "@/data/taxRules";
import { calculateIpoStcgTax } from "@/helpers/ipo";
import { buildPortfolioTaxHarvestingData } from "@/helpers/tax-harvesting/taxHarvestingLots";
import type { RawTxItem } from "@/types/transactions";

describe("Centralized taxRules constants & debt slab calculation", () => {
  test("formats exemption lakhs label cleanly", () => {
    expect(formatExemptionLakhsLabel(EQUITY_LTCG_EXEMPTION_INR)).toBe("₹1.25L");
    expect(formatExemptionLakhsLabel(0)).toBe("₹0L");
  });

  test("IPO STCG tax uses centralized 20% + 4% cess constants", () => {
    const res = calculateIpoStcgTax(10000);
    expect(res.baseTax).toBe(10000 * EQUITY_STCG_RATE);
    expect(res.cess).toBe(res.baseTax * HEALTH_EDUCATION_CESS_RATE);
    expect(res.totalTax).toBe(res.baseTax + res.cess);
  });

  test("Debt tax rate is configurable (0% default vs non-zero slab)", () => {
    const txs: RawTxItem[] = [
      {
        id: 1,
        date: "2024-06-01",
        type: "PURCHASE",
        units: 100,
        nav: 100,
        amount: 10000,
        schemeName: "HDFC Liquid Fund",
        schemeCategory: "Debt Liquid",
        memberName: "Dishen",
        folioNo: "F1",
      },
      {
        id: 2,
        date: "2026-06-01",
        type: "REDEMPTION",
        units: 100,
        nav: 110,
        amount: 11000,
        schemeName: "HDFC Liquid Fund",
        schemeCategory: "Debt Liquid",
        memberName: "Dishen",
        folioNo: "F1",
      },
    ];

    const defaultReport = buildPortfolioTaxHarvestingData(
      [],
      txs,
      "2026-06-15",
      ["Dishen"]
    );
    expect(defaultReport.currentFyTaxReport.totalDebtTaxPayable).toBe(0);

    const slab30Report = buildPortfolioTaxHarvestingData(
      [],
      txs,
      "2026-06-15",
      ["Dishen"],
      30
    );
    expect(slab30Report.currentFyTaxReport.totalRealizedDebt).toBe(1000);
    expect(slab30Report.currentFyTaxReport.totalDebtTaxPayable).toBe(300);
    expect(EQUITY_LTCG_RATE).toBe(0.125);
  });
});
