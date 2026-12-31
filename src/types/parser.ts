export interface HoldingParsed {
  schemeName: string;
  folioNo: string;
  balanceUnits: number;
  purchaseNav: number;
  purchaseValue: number;
  currentNav: number;
  currentValue: number;
  dividend: number;
  gain: number;
  holdingDays: number;
  absoluteReturn: number;
  cagr: number | null;
  xirr?: number | null;
  comments: string | null;
  category: string;
  memberName: string;
  memberPan: string;
  isin?: string | null;
  annualisedReturn?: number | null;
}

export interface ParseResult {
  asOfDate: string;
  holdings: HoldingParsed[];
  familyCagr?: number | null;
  familyXirr?: number | null;
  memberCagrs?: {
    memberName: string;
    cagr: number | null;
    xirr?: number | null;
  }[];
  schemaWarnings?: string[];
  unrecognizedColumns?: string[];
}

export type PortfolioColumnKey =
  | "schemeName"
  | "folioNo"
  | "balanceUnits"
  | "purchaseNav"
  | "purchaseValue"
  | "currentNav"
  | "currentValue"
  | "dividend"
  | "gain"
  | "holdingDays"
  | "absoluteReturn"
  | "xirr"
  | "comments";
