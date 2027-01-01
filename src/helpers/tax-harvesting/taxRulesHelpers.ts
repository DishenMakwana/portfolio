import {
  DEBT_LTCG_LEGACY_HOLDING_DAYS,
  EQUITY_LTCG_EXEMPTION_INR,
  EQUITY_LTCG_HOLDING_DAYS,
} from "@/data/taxRules";
import type { TaxHorizonInfo } from "@/types/transactions";
import { calculateTransactionHoldingDays } from "@/utils/dates";
import { isMemberDeceased as checkMemberDeceased } from "@/utils/formatters";

export function getFinancialYearLabel(dateStr: string): string {
  const [yText, mText] = dateStr.split("-");
  const year = Number(yText);
  const month = Number(mText);
  const startYear = month < 4 ? year - 1 : year;
  return `FY ${startYear}-${String(startYear + 1).slice(-2)}`;
}

export function getFinancialYearBounds(fyLabel: string): {
  startDate: string;
  endDate: string;
  startYear: number;
} {
  const match = fyLabel.match(/FY\s*(\d{4})/i);
  const startYear = match ? parseInt(match[1], 10) : new Date().getFullYear();
  return {
    startDate: `${startYear}-04-01`,
    endDate: `${startYear + 1}-03-31`,
    startYear,
  };
}

/**
 * Checks if a family member is deceased based on DB accountStatus.
 */
export function isMemberDeceased(accountStatus?: string | null): boolean {
  return checkMemberDeceased(accountStatus);
}

export function getMemberExemptionLimit(
  memberName: string,
  fyStartYear: number,
  deceasedMembers?: Record<string, number | null>
): number {
  const norm = memberName.trim().toUpperCase();
  if (deceasedMembers && norm in deceasedMembers) {
    const effectiveFy = deceasedMembers[norm];
    if (effectiveFy == null || fyStartYear >= effectiveFy) {
      return 0;
    }
  }
  return EQUITY_LTCG_EXEMPTION_INR;
}

/**
 * Checks if a category or scheme name corresponds to a Debt / Ultra Short / Liquid fund.
 */
export function isDebtFundScheme(
  schemeName?: string | null,
  category?: string | null
): boolean {
  const text = `${schemeName || ""} ${category || ""}`.toLowerCase();
  return (
    text.includes("ultra short") ||
    text.includes("liquid") ||
    text.includes("short duration") ||
    text.includes("low duration") ||
    text.includes("short term") ||
    text.includes("medium duration") ||
    text.includes("medium term") ||
    text.includes("long duration") ||
    text.includes("money market") ||
    text.includes("treasury") ||
    text.includes("floater") ||
    text.includes("floating rate") ||
    text.includes("overnight") ||
    text.includes("banking and psu") ||
    text.includes("banking & psu") ||
    text.includes("corporate bond") ||
    text.includes("credit risk") ||
    text.includes("dynamic bond") ||
    text.includes("gilt") ||
    text.includes("target maturity") ||
    text.includes("fixed maturity") ||
    text.includes("fmp") ||
    (text.includes("debt") &&
      !text.includes("equity & debt") &&
      !text.includes("equity and debt"))
  );
}

/**
 * Checks if a category or scheme name corresponds to an ELSS (Tax Saver) fund.
 */
export function isElssScheme(
  category?: string | null,
  schemeName?: string | null
): boolean {
  const cat = (category || "").toUpperCase();
  const name = (schemeName || "").toUpperCase();
  return (
    cat.includes("ELSS") ||
    cat.includes("TAX SAV") ||
    name.includes("ELSS") ||
    name.includes("TAX SAVER") ||
    name.includes("TAX PLAN") ||
    name.includes("LONG TERM EQUITY")
  );
}

/**
 * Computes the Tax Horizon (LTCG vs STCG), holding days, and ELSS 3-year lock-in status for a transaction.
 */
export function getTaxHorizon(
  txDate: string,
  category?: string | null,
  schemeName?: string | null,
  asOfDate?: string
): TaxHorizonInfo {
  const holdingDays = calculateTransactionHoldingDays(
    txDate,
    asOfDate || new Date().toISOString().slice(0, 10)
  );

  const isLtcg = holdingDays > EQUITY_LTCG_HOLDING_DAYS;
  const isElss = isElssScheme(category, schemeName);
  const isElssLocked = isElss && holdingDays < DEBT_LTCG_LEGACY_HOLDING_DAYS;
  const lockDaysRemaining = isElssLocked
    ? Math.max(0, DEBT_LTCG_LEGACY_HOLDING_DAYS - holdingDays)
    : 0;
  const daysToLtcg = isLtcg
    ? 0
    : Math.max(0, EQUITY_LTCG_HOLDING_DAYS + 1 - holdingDays);

  return {
    taxType: isLtcg ? "LTCG" : "STCG",
    holdingDays,
    isElssLocked,
    lockDaysRemaining,
    daysToLtcg,
  };
}
