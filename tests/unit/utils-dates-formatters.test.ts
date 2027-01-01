import { describe, expect, setSystemTime, test } from "bun:test";
import {
  calculateTransactionHoldingDays,
  eachDay,
  eachMonth,
  formatDisplayDate,
  formatHoldingDuration,
  getPresetDateRange,
  isCacheFresh,
  isDateInRange,
  normalizeToDateKey,
  parseDateToMidnightMs,
  parseHistoryDate,
  parseMonthYear,
  parseToLocalMidnight,
  startOfMonth,
  toDateKey,
} from "../../src/utils/dates";
import {
  formatAthDiffAmount,
  formatAthVal,
  formatAssetDisplayName,
  formatAxisRupee,
  formatCurrency,
  formatCurrencyWithDecimals,
  formatDate,
  formatDateDDMMYY,
  formatDateDDMMYYYY,
  formatDateSlashDDMMYYYY,
  formatFyTableValue,
  formatHoldingYearsAndDays,
  formatIndianAmount,
  formatIndianNumber,
  formatInr,
  formatInrCompact,
  formatLocalDateStr,
  formatMetricDiff,
  formatNullableDate,
  formatNullablePercent,
  formatPct,
  formatPercent,
  formatPointDelta,
  formatSvgCoordinate,
  formatUnits,
  formatUploadedAt,
  formatZerodhaAccountName,
  formatZerodhaMemberShortName,
  getFundDetailsUrl,
  getMemberShortName,
  getZerodhaClientBadgeStyle,
  isMemberDeceased,
  parseLocalDate,
  polarToCartesian,
} from "../../src/utils/formatters";
import {
  DEFAULT_ZERODHA_BADGE_STYLE,
  ZERODHA_BADGE_PALETTE,
} from "../../src/data/memberMeta";

describe("utils/dates", () => {
  test("toDateKey and startOfMonth format and clamp local dates", () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(toDateKey(new Date(2024, 1, 29))).toBe("2024-02-29");
    expect(toDateKey(startOfMonth(new Date(2026, 6, 19)))).toBe("2026-07-01");
    expect(toDateKey(startOfMonth(new Date(2026, 11, 31)))).toBe("2026-12-01");
  });

  test("eachMonth and eachDay iterate inclusively and handle inverted ranges", () => {
    const months = eachMonth(new Date(2025, 10, 15), new Date(2026, 1, 3));
    expect(months.map(toDateKey)).toEqual([
      "2025-11-01",
      "2025-12-01",
      "2026-01-01",
      "2026-02-01",
    ]);
    expect(eachMonth(new Date(2026, 5, 1), new Date(2026, 4, 1))).toEqual([]);

    const days = eachDay(new Date(2026, 0, 30), new Date(2026, 1, 2));
    expect(days.map(toDateKey)).toEqual([
      "2026-01-30",
      "2026-01-31",
      "2026-02-01",
      "2026-02-02",
    ]);
    expect(eachDay(new Date(2026, 1, 5), new Date(2026, 1, 4))).toEqual([]);
  });

  test("parseMonthYear handles valid, lowercase, unknown month, and malformed labels", () => {
    expect(toDateKey(parseMonthYear("APR 26"))).toBe("2026-04-01");
    expect(toDateKey(parseMonthYear("  dec   25 "))).toBe("2025-12-01");
    expect(toDateKey(parseMonthYear("XYZ 26"))).toBe("2026-01-01");
    expect(parseMonthYear("APR").getTime()).toBe(0);
    expect(parseMonthYear("APR 20 26").getTime()).toBe(0);
  });

  test("parseToLocalMidnight and parseHistoryDate parse formats, cache hits, and invalid input", () => {
    expect(Number.isNaN(parseToLocalMidnight("").getTime())).toBe(true);
    expect(Number.isNaN(parseToLocalMidnight("not-a-date").getTime())).toBe(
      true
    );
    expect(Number.isNaN(parseToLocalMidnight("01-02-26").getTime())).toBe(true);

    const fromIsoKey = parseToLocalMidnight("2026-07-13");
    const fromIsoCached = parseToLocalMidnight("2026-07-13");
    expect(fromIsoKey.toISOString()).toBe("2026-07-13T12:00:00.000Z");
    expect(fromIsoCached.getTime()).toBe(fromIsoKey.getTime());
    expect(fromIsoCached).not.toBe(fromIsoKey);

    expect(parseToLocalMidnight("13-07-2026").toISOString()).toBe(
      "2026-07-13T12:00:00.000Z"
    );
    expect(parseToLocalMidnight("13/07/2026").toISOString()).toBe(
      "2026-07-13T12:00:00.000Z"
    );
    expect(parseToLocalMidnight("2026.07.13").toISOString()).toBe(
      "2026-07-13T12:00:00.000Z"
    );
    expect(parseToLocalMidnight("Jul 13, 2026").toISOString()).toBe(
      "2026-07-13T12:00:00.000Z"
    );
    expect(parseHistoryDate("2026-07-13").toISOString()).toBe(
      "2026-07-13T12:00:00.000Z"
    );
  });

  test("formatDisplayDate and normalizeToDateKey handle ISO, DMY, slash, empty, and passthrough", () => {
    expect(formatDisplayDate("")).toBe("—");
    expect(formatDisplayDate("2026-7-3")).toBe("03-07-2026");
    expect(formatDisplayDate("3-7-2026")).toBe("03-07-2026");
    expect(formatDisplayDate("2026/07/03")).toBe("03-07-2026");
    expect(formatDisplayDate("raw-label")).toBe("raw-label");

    expect(normalizeToDateKey("")).toBe("");
    expect(normalizeToDateKey("2026-7-3")).toBe("2026-07-03");
    expect(normalizeToDateKey("3/7/2026")).toBe("2026-07-03");
    expect(normalizeToDateKey("raw-label")).toBe("raw-label");
  });

  test("calculateTransactionHoldingDays covers empty, invalid, explicit, future, and fallback dates", () => {
    expect(calculateTransactionHoldingDays("")).toBe(0);
    expect(calculateTransactionHoldingDays("bad-date", "2026-07-13")).toBe(0);
    expect(calculateTransactionHoldingDays("2026-07-01", "2026-07-11")).toBe(
      10
    );
    expect(calculateTransactionHoldingDays("2026-07-20", "2026-07-11")).toBe(0);

    try {
      setSystemTime(new Date("2026-07-11T12:00:00.000Z"));
      expect(calculateTransactionHoldingDays("2026-07-01", null)).toBe(10);
      expect(calculateTransactionHoldingDays("2026-07-01", "invalid")).toBe(10);
    } finally {
      setSystemTime();
    }
  });

  test("isDateInRange validates inclusive bounds, missing endpoints, and bad input", () => {
    expect(isDateInRange("", "2026-01-01", "2026-12-31")).toBe(false);
    expect(isDateInRange("2026-05-10", "", "")).toBe(true);
    expect(isDateInRange("not-a-date", "2026-01-01", "2026-12-31")).toBe(false);
    expect(isDateInRange("2026-01-01", "2026-01-01", "2026-01-31")).toBe(true);
    expect(isDateInRange("31-01-2026", "2026-01-01", "2026-01-31")).toBe(true);
    expect(isDateInRange("2025-12-31", "2026-01-01", "2026-01-31")).toBe(false);
    expect(isDateInRange("2026-02-01", "2026-01-01", "2026-01-31")).toBe(false);
    expect(isDateInRange("2026-05-10", "2026-05-01", "")).toBe(true);
    expect(isDateInRange("2026-05-10", "", "2026-05-31")).toBe(true);
  });

  test("getPresetDateRange resolves every preset across both FY halves", () => {
    try {
      setSystemTime(new Date(2026, 6, 15, 12, 0, 0));
      expect(getPresetDateRange("today")).toEqual({
        start: "2026-07-15",
        end: "2026-07-15",
      });
      expect(getPresetDateRange("yesterday")).toEqual({
        start: "2026-07-14",
        end: "2026-07-14",
      });
      expect(getPresetDateRange("last-7")).toEqual({
        start: "2026-07-08",
        end: "2026-07-15",
      });
      expect(getPresetDateRange("this-month")).toEqual({
        start: "2026-07-01",
        end: "2026-07-31",
      });
      expect(getPresetDateRange("last-month")).toEqual({
        start: "2026-06-01",
        end: "2026-06-30",
      });
      expect(getPresetDateRange("last-30")).toEqual({
        start: "2026-06-15",
        end: "2026-07-15",
      });
      expect(getPresetDateRange("last-90")).toEqual({
        start: "2026-04-16",
        end: "2026-07-15",
      });
      expect(getPresetDateRange("this-quarter")).toEqual({
        start: "2026-07-01",
        end: "2026-09-30",
      });
      expect(getPresetDateRange("this-fy")).toEqual({
        start: "2026-04-01",
        end: "2027-03-31",
      });
      expect(getPresetDateRange("last-fy")).toEqual({
        start: "2025-04-01",
        end: "2026-03-31",
      });
      expect(getPresetDateRange("unknown")).toEqual({ start: "", end: "" });

      // Jan-Mar belongs to the previous calendar year's FY start
      setSystemTime(new Date(2026, 1, 10, 12, 0, 0));
      expect(getPresetDateRange("this-fy")).toEqual({
        start: "2025-04-01",
        end: "2026-03-31",
      });
      expect(getPresetDateRange("last-fy")).toEqual({
        start: "2024-04-01",
        end: "2025-03-31",
      });
    } finally {
      setSystemTime();
    }
  });

  test("formatHoldingDuration handles null, inverted, borrows, and default end date", () => {
    expect(formatHoldingDuration(null)).toBeNull();
    expect(formatHoldingDuration(undefined)).toBeNull();
    expect(formatHoldingDuration("")).toBeNull();
    expect(formatHoldingDuration("bad-date")).toBeNull();
    expect(formatHoldingDuration("2026-07-20", "2026-07-10")).toEqual({
      days: 0,
      label: "0d",
    });
    expect(formatHoldingDuration("2026-07-10", "2026-07-10")).toEqual({
      days: 0,
      label: "0d",
    });
    // Day borrow and month borrow: 2025-03-20 -> 2026-02-10
    expect(formatHoldingDuration("2025-03-20", "2026-02-10")).toEqual({
      days: 327,
      label: "10m 21d",
    });
    expect(formatHoldingDuration("2024-01-10", "2026-03-15")).toEqual({
      days: 795,
      label: "2y 2m 5d",
    });
    expect(formatHoldingDuration("2025-01-10", "2026-01-10")).toEqual({
      days: 365,
      label: "1y",
    });

    try {
      setSystemTime(new Date("2026-07-15T12:00:00.000Z"));
      expect(formatHoldingDuration("2026-07-10")).toEqual({
        days: 5,
        label: "5d",
      });
    } finally {
      setSystemTime();
    }
  });

  test("isCacheFresh enforces Asia/Kolkata calendar-day rollover", () => {
    expect(isCacheFresh(null)).toBe(false);
    expect(isCacheFresh(undefined)).toBe(false);
    expect(isCacheFresh("")).toBe(false);
    expect(isCacheFresh("not-an-iso")).toBe(false);

    try {
      // 2026-06-15 19:00 UTC == 2026-06-16 00:30 IST
      setSystemTime(new Date("2026-06-15T19:00:00.000Z"));
      expect(isCacheFresh("2026-06-15T18:31:00.000Z")).toBe(true); // 00:01 IST on June 16
      expect(isCacheFresh("2026-06-15T18:29:00.000Z")).toBe(false); // 23:59 IST on June 15
    } finally {
      setSystemTime();
    }
  });

  test("parseDateToMidnightMs parses DD-MM-YYYY, YYYY-MM-DD, fallback, and empty", () => {
    expect(Number.isNaN(parseDateToMidnightMs(""))).toBe(true);
    expect(parseDateToMidnightMs("13-07-2026")).toBe(
      new Date(2026, 6, 13).getTime()
    );
    expect(parseDateToMidnightMs("2026-07-13")).toBe(
      Date.UTC(2026, 6, 13, 12, 0, 0)
    );
    expect(parseDateToMidnightMs("13/07/2026")).toBe(
      Date.UTC(2026, 6, 13, 12, 0, 0)
    );
  });
});

describe("utils/formatters", () => {
  test("currency and Indian number formatters handle zero, sub-paisa, negative, and custom decimals", () => {
    expect(formatCurrency(1234567)).toBe("₹12,34,567.00");
    expect(formatCurrency(1234567, 0)).toBe("₹12,34,567");
    expect(formatCurrency(0.004)).toBe("₹0.00");
    expect(formatCurrency(-0.004)).toBe("₹0.00");
    expect(formatCurrency(-1250.5, 2)).toBe("-₹1,250.50");
    expect(formatCurrency(12.3456, 4)).toBe("₹12.3456");

    expect(formatIndianNumber(0)).toBe("—");
    expect(formatIndianNumber(1234567.89)).toBe("12,34,567.89");
    expect(formatIndianNumber(-5000, 0)).toBe("-5,000");
    expect(formatIndianNumber(1.234, 3)).toBe("1.234");

    expect(formatIndianAmount(0)).toBe("0.00");
    expect(formatIndianAmount(-0.001)).toBe("0.00");
    expect(formatIndianAmount(39337602.41)).toBe("3,93,37,602.41");
    expect(formatIndianAmount(12.3, 3)).toBe("12.300");

    expect(formatCurrencyWithDecimals(1234.56)).toBe("₹1,234.56");
    expect(formatInr(1234.5)).toBe("₹1,234.50");
    expect(formatInr(1234.5, 0)).toBe("₹1,235");
  });

  test("compact rupee and axis formatters cover Cr, L, K, sign, and small values", () => {
    expect(formatInrCompact(10_000_000)).toBe("₹1.00\u00A0Cr");
    expect(formatInrCompact(-25_000_000)).toBe("-₹2.50\u00A0Cr");
    expect(formatInrCompact(15_000_000, true)).toBe("+₹1.50\u00A0Cr");
    expect(formatInrCompact(-1_995_682.01)).toBe("-₹19.96\u00A0L");
    expect(formatInrCompact(4_362_456.55, true)).toBe("+₹43.62\u00A0L");
    expect(formatInrCompact(5000)).toBe("₹5,000.00");
    expect(formatInrCompact(5000, true)).toBe("+₹5,000.00");
    expect(formatInrCompact(0, true)).toBe("₹0.00");

    expect(formatAxisRupee(45_000_000)).toBe("₹4.5 Cr");
    expect(formatAxisRupee(1_200_000)).toBe("₹12 L");
    expect(formatAxisRupee(50_000)).toBe("₹50 K");
    expect(formatAxisRupee(500)).toBe("₹500");
    expect(formatAxisRupee(0)).toBe("₹0");
  });

  test("percent, units, and point delta formatters", () => {
    expect(formatPercent(5.234)).toBe("+5.23%");
    expect(formatPercent(0)).toBe("+0.00%");
    expect(formatPercent(-2.1)).toBe("-2.10%");

    expect(formatNullablePercent(null)).toBe("N/A");
    expect(formatNullablePercent(5.23)).toBe("+5.23%");
    expect(formatNullablePercent(-1.5)).toBe("-1.50%");

    expect(formatPct(5.234)).toBe("5.23%");
    expect(formatPct(-0.5)).toBe("-0.50%");

    expect(formatUnits(38.769999999999996)).toBe("38.77");
    expect(formatUnits(134.901)).toBe("134.901");
    expect(formatUnits(100)).toBe("100");
    expect(formatUnits(0)).toBe("0");
    expect(formatUnits(12.3456, 2)).toBe("12.35");

    expect(formatPointDelta(1.5)).toBe("+1.50 pp");
    expect(formatPointDelta(0)).toBe("+0.00 pp");
    expect(formatPointDelta(-0.3)).toBe("-0.30 pp");
  });

  test("date and timestamp formatters handle valid, IST rollover, null, and invalid values", () => {
    expect(toDateKey(parseLocalDate("2026-07-13"))).toBe("2026-07-13");
    expect(formatLocalDateStr("2026-07-13")).toContain("2026");

    expect(formatDate("2026-07-13")).toBe("13 Jul 2026");
    expect(formatDate("13-07-2026")).toBe("13 Jul 2026");
    expect(formatDate(new Date("2026-07-13T00:00:00.000Z"))).toBe(
      "13 Jul 2026"
    );
    expect(formatDate("invalid-date")).toBe("invalid-date");
    expect(formatDate(new Date("invalid"))).toBe("N/A");

    expect(formatNullableDate(null)).toBe("N/A");
    expect(formatNullableDate("2026-07-13")).toBe("13 Jul 2026");

    expect(formatDateDDMMYYYY(null)).toBe("N/A");
    expect(formatDateDDMMYYYY(undefined)).toBe("N/A");
    expect(formatDateDDMMYYYY("")).toBe("N/A");
    expect(formatDateDDMMYYYY("2026-07-13")).toBe("13-07-2026");
    expect(formatDateDDMMYYYY(new Date("2026-07-13T00:00:00.000Z"))).toBe(
      "13-07-2026"
    );
    expect(formatDateDDMMYYYY("bad")).toBe("bad");
    expect(formatDateDDMMYYYY(new Date("invalid"))).toBe("N/A");

    expect(formatDateDDMMYY(null)).toBe("N/A");
    expect(formatDateDDMMYY(undefined)).toBe("N/A");
    expect(formatDateDDMMYY("")).toBe("N/A");
    expect(formatDateDDMMYY("2026-07-13")).toBe("13-07-26");
    expect(formatDateDDMMYY("08 Jul 2026")).toBe("08-07-26");
    expect(formatDateDDMMYY("03 Sept 2026")).toBe("03-09-26");
    expect(formatDateDDMMYY("30 Dec 2026")).toBe("30-12-26");
    expect(formatDateDDMMYY(new Date("2026-07-13T00:00:00.000Z"))).toBe(
      "13-07-26"
    );
    expect(formatDateDDMMYY("bad")).toBe("bad");
    expect(formatDateDDMMYY(new Date("invalid"))).toBe("N/A");

    expect(formatDateSlashDDMMYYYY(null)).toBe("N/A");
    expect(formatDateSlashDDMMYYYY(undefined)).toBe("N/A");
    expect(formatDateSlashDDMMYYYY("2026-10-02T19:00:00.000Z")).toBe(
      "03/10/2026"
    );
    expect(formatDateSlashDDMMYYYY(new Date("2026-09-16T05:00:00.000Z"))).toBe(
      "16/09/2026"
    );
    expect(formatDateSlashDDMMYYYY("bad")).toBe("bad");
    expect(formatDateSlashDDMMYYYY(new Date("invalid"))).toBe("N/A");

    expect(formatUploadedAt(null)).toBe("N/A");
    expect(formatUploadedAt(undefined)).toBe("N/A");
    expect(formatUploadedAt("2026-07-13T10:20:00Z")).toContain("13 Jul");
  });

  test("holding duration and metric diff formatters cover every branch", () => {
    expect(formatHoldingYearsAndDays(0)).toBe("0d");
    expect(formatHoldingYearsAndDays(15)).toBe("15d");
    expect(formatHoldingYearsAndDays(60)).toBe("2m");
    expect(formatHoldingYearsAndDays(75)).toBe("2m 15d");
    expect(formatHoldingYearsAndDays(365)).toBe("1yr");
    expect(formatHoldingYearsAndDays(395)).toBe("1yr 1m");
    expect(formatHoldingYearsAndDays(370)).toBe("1yr 5d");
    expect(formatHoldingYearsAndDays(400)).toBe("1yr 1m 5d");

    expect(formatMetricDiff(null, "N/A", "text-slate-500")).toEqual({
      sub: "N/A",
      subColor: "text-slate-500",
    });
    expect(formatMetricDiff(undefined, "Base", "text-slate-500")).toEqual({
      sub: "Base",
      subColor: "text-slate-500",
    });
    expect(formatMetricDiff(0.2, "Base", "text-slate-500")).toEqual({
      sub: "No change",
      subColor: "text-slate-400",
    });
    expect(formatMetricDiff(-0.3, "Base", "text-slate-500")).toEqual({
      sub: "No change",
      subColor: "text-slate-400",
    });
    expect(formatMetricDiff(1250, "Base", "text-slate-500")).toEqual({
      sub: "+₹1,250.00 vs last",
      subColor: "text-emerald-400",
    });
    expect(formatMetricDiff(-1250, "Base", "text-slate-500")).toEqual({
      sub: "-₹1,250.00 vs last",
      subColor: "text-red-400",
    });
  });

  test("member, URL, asset display, Zerodha, ATH, FY, and SVG helpers", () => {
    expect(getMemberShortName("Ramesh Shah", "RS")).toBe("RS");
    expect(getMemberShortName("   ")).toBe("");
    expect(getMemberShortName("Ramesh")).toBe("Ramesh");
    expect(getMemberShortName("Ramesh K Shah")).toBe("Ramesh");
    expect(getMemberShortName("Ramesh Shah HUF")).toBe("Ramesh HUF");
    expect(getMemberShortName("Ramesh Shah (HUF)")).toBe("Ramesh HUF");

    expect(isMemberDeceased("DECEASED")).toBe(true);
    expect(isMemberDeceased(" deceased ")).toBe(true);
    expect(isMemberDeceased("ACTIVE")).toBe(false);
    expect(isMemberDeceased(null)).toBe(false);

    expect(getFundDetailsUrl(null)).toBe("/holdings");
    expect(getFundDetailsUrl(undefined)).toBe("/holdings");
    expect(getFundDetailsUrl("msfl_123")).toBe("/fund/msfl_123");
    expect(getFundDetailsUrl("z_abc")).toBe("/fund/z_abc");
    expect(getFundDetailsUrl("sold_-42")).toBe("/fund/sold_42");
    expect(getFundDetailsUrl("non-numeric")).toBe("/fund/non-numeric");
    expect(getFundDetailsUrl(-7)).toBe("/fund/sold_7");
    expect(getFundDetailsUrl(7, true)).toBe("/fund/sold_7");
    expect(getFundDetailsUrl(7)).toBe("/fund/7");

    expect(formatAssetDisplayName("", "")).toBe("—");
    expect(formatAssetDisplayName("INFY", "")).toBe("INFY");
    expect(formatAssetDisplayName("", "Infosys Ltd")).toBe("Infosys Ltd");
    expect(formatAssetDisplayName("TCS", "tcs")).toBe("tcs");
    expect(formatAssetDisplayName("HDFC", "HDFC Flexi Cap")).toBe(
      "HDFC Flexi Cap"
    );
    expect(formatAssetDisplayName("TCS", "Tata Consultancy Services")).toBe(
      "TCS - Tata Consultancy Services"
    );

    expect(formatZerodhaMemberShortName("AB1234", "  Dev  ")).toBe("Dev");
    expect(formatZerodhaMemberShortName(null)).toBe("");
    expect(formatZerodhaMemberShortName("   ")).toBe("");
    expect(formatZerodhaMemberShortName("AB1234")).toBe("AB1234");
    expect(formatZerodhaMemberShortName("Dev Shah")).toBe("Dev");

    expect(getZerodhaClientBadgeStyle("AB1234", "custom-badge")).toBe(
      "custom-badge"
    );
    expect(getZerodhaClientBadgeStyle(null)).toBe(DEFAULT_ZERODHA_BADGE_STYLE);
    const badgeA = getZerodhaClientBadgeStyle("AB1234");
    expect(ZERODHA_BADGE_PALETTE).toContain(badgeA);
    expect(getZerodhaClientBadgeStyle("AB1234")).toBe(badgeA);

    expect(formatZerodhaAccountName("AB1234", "Dev Shah")).toBe("Dev (AB1234)");
    expect(formatZerodhaAccountName("AB1234", "Dev Shah", "DS")).toBe(
      "DS (AB1234)"
    );
    expect(formatZerodhaAccountName("DEV", "Dev")).toBe("Dev");
    expect(formatZerodhaAccountName("", "Dev Shah")).toBe("Dev");
    expect(formatZerodhaAccountName("AB1234", "")).toBe("AB1234");
    expect(formatZerodhaAccountName("", "")).toBe("Zerodha Account");

    expect(formatAthVal(12345.67, true)).toBe("₹12,345.67");
    expect(formatAthVal(12345.67, false)).toBe("12,345.67");

    expect(formatAthDiffAmount(0.005, true)).toBe("₹0.00");
    expect(formatAthDiffAmount(0.005, false)).toBe("0.00 pts");
    expect(formatAthDiffAmount(250, true)).toBe("+₹250.00");
    expect(formatAthDiffAmount(-250, false)).toBe("-250.00 pts");

    expect(formatFyTableValue(Number.NaN, false)).toBe("-");
    expect(formatFyTableValue(12.345, true)).toBe("12.35%");
    expect(formatFyTableValue(5000, false)).toBe("₹5,000.00");

    expect(polarToCartesian(100, 100, 50, 0)).toEqual({ x: 150, y: 100 });
    expect(polarToCartesian(100, 100, 50, 90).x).toBeCloseTo(100, 6);
    expect(polarToCartesian(100, 100, 50, 90).y).toBeCloseTo(150, 6);
    expect(formatSvgCoordinate(12.3456789)).toBe("12.345679");
  });
});
