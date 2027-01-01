/**
 * Centralized statutory Indian capital-gains & mutual-fund tax constants.
 * Single source of truth for both backend calculations and UI labels.
 */

export const EQUITY_LTCG_EXEMPTION_INR = 125000 as const;

export const EQUITY_LTCG_RATE_PCT = 12.5 as const;
export const EQUITY_LTCG_RATE = 0.125 as const;

export const EQUITY_STCG_RATE_PCT = 20 as const;
export const EQUITY_STCG_RATE = 0.2 as const;

export const HEALTH_EDUCATION_CESS_PCT = 4 as const;
export const HEALTH_EDUCATION_CESS_RATE = 0.04 as const;

export const EQUITY_LTCG_HOLDING_DAYS = 365 as const;
export const DEBT_LTCG_LEGACY_HOLDING_DAYS = 1095 as const;

export const DEBT_SPECIFIED_FUND_CUTOFF_DATE = "2023-04-01" as const;
export const STAMP_DUTY_EFFECTIVE_DATE = "2020-07-01" as const;

/** Default global debt-fund marginal slab rate (%) — editable in UI settings. */
export const DEFAULT_DEBT_TAX_RATE_PCT = 0 as const;
export const DEBT_TAX_SLAB_OPTIONS = [0, 5, 10, 15, 20, 30] as const;

/** Formats rupee exemption cleanly (e.g. `125000` -> `"₹1.25L"`). */
export function formatExemptionLakhsLabel(limitInr: number): string {
  const lakhs = limitInr / 100000;
  return `₹${Number.isInteger(lakhs) ? lakhs : Number(lakhs.toFixed(2))}L`;
}
