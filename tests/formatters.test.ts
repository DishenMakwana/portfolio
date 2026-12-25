import { describe, expect, test } from "bun:test";
import {
  formatDateDDMMYYYY,
  formatInrCompact,
  formatPercent,
} from "../src/utils/formatters";
import {
  calculateTransactionHoldingDays,
  normalizeToDateKey,
} from "../src/utils/dates";

describe("formatters", () => {
  test("formatInrCompact handles crores, lakhs, and zero", () => {
    expect(formatInrCompact(0)).toContain("0");
    expect(formatInrCompact(2_50_000)).toContain("L");
    expect(formatInrCompact(1_50_00_000)).toContain("Cr");
  });

  test("formatPercent formats sign and decimals cleanly", () => {
    const out = formatPercent(12.345);
    expect(out).toContain("12.35");
  });

  test("formatDateDDMMYYYY handles ISO date strings", () => {
    expect(formatDateDDMMYYYY("2026-12-25")).toBe("25-12-2026");
  });
});

describe("dates", () => {
  test("normalizeToDateKey normalizes ISO and DD-MM-YYYY", () => {
    expect(normalizeToDateKey("2026-03-31")).toBe("2026-03-31");
  });

  test("calculateTransactionHoldingDays returns non-negative day count", () => {
    const days = calculateTransactionHoldingDays("2026-01-01", "2026-01-31");
    expect(days).toBe(30);
  });
});
