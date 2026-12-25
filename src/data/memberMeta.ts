/**
 * memberMeta.ts
 *
 * Central constants for member metadata.
 * All member-specific configuration (deceased status, display names, etc.)
 * must be defined here — never inline in business logic or components.
 */

/**
 * Normalized uppercase full names of family members who are deceased.
 * Post FY 2025-26 (startYear >= 2025) their Section 112A LTCG exemption limit is ₹0.
 */
export const DECEASED_MEMBER_NAMES: ReadonlySet<string> = new Set([
  "SHAILESH RAMJIBHAI MAKWANA",
]);

/**
 * Primary Zerodha Client IDs.
 */
const ZERODHA_CLIENT_IDS = {
  DISHEN: "SQY316",
  NENCY: "QIJ676",
} as const;

export const DEFAULT_ZERODHA_CLIENT_ID = ZERODHA_CLIENT_IDS.DISHEN;

/**
 * Short display names for Zerodha demat accounts, keyed by clientId.
 */
export const ZERODHA_MEMBER_SHORT_NAMES: Readonly<Record<string, string>> = {
  [ZERODHA_CLIENT_IDS.DISHEN]: "Dishen",
  [ZERODHA_CLIENT_IDS.NENCY]: "Nency",
};

/**
 * Mapping from full member names / variations to short display names.
 */
export const MEMBER_SHORT_NAMES: Readonly<Record<string, string>> = {
  "MAKWANA DISHEN ALPESHBHAI": "Dishen",
  "DISHEN ALPESHBHAI MAKWANA": "Dishen",
  "DISHEN MAKWANA": "Dishen",
  DISHEN: "Dishen",
  "MAKWANA NENCY DISHEN": "Nency",
  "NENCY DISHEN MAKWANA": "Nency",
  "NENCY MAKADIA": "Nency",
  NENCY: "Nency",
};

/**
 * Badge styling configuration by clientId.
 */
export const ZERODHA_CLIENT_BADGE_STYLES: Readonly<Record<string, string>> = {
  [ZERODHA_CLIENT_IDS.NENCY]:
    "bg-purple-500/15 text-purple-300 border border-purple-500/30",
  [ZERODHA_CLIENT_IDS.DISHEN]:
    "bg-teal-500/15 text-teal-300 border border-teal-500/30",
};

export const DEFAULT_ZERODHA_BADGE_STYLE =
  "bg-teal-500/15 text-teal-300 border border-teal-500/30";
