import type { BullionRates, ChartDataPoint } from "./bullion";
import type { AthCorrectionData } from "./overview";
import type { TransactionType } from "./transactions";
import type { AutoMapStatus } from "./mapping";
import type { WatchlistVroHolding, WatchlistVroSector } from "./watchlist";
import type {
  GrowwMarketCapData,
  GrowwAssetAllocationData,
  GrowwAdvancedRatiosData,
} from "./fund-details";

export interface HoldingDetails {
  id: number;
  schemeId: number;
  memberId: number;
  schemeName: string;
  category: string;
  schemeCodeApi: string | null;
  folioNo: string;
  balanceUnits: number;
  purchaseNav: number;
  purchaseValue: number;
  currentNav: number;
  currentValue: number;
  gain: number;
  holdingDays: number;
  absoluteReturn: number;
  cagr: number;
  comments: string | null;
  memberName: string;
  memberPan: string | null;
  modeOfHolding: string | null;
  kycStatus: string | null;
  ucc: string | null;
  email: string | null;
  mobile: string | null;
  nominee: string | null;
  isin?: string | null;
  sector?: string | null;
  marketCapCategory?: string | null;
  annualisedReturn?: number | null;
  marketCap?: GrowwMarketCapData | null;
  assetAllocation?: GrowwAssetAllocationData | null;
  advancedRatios?: GrowwAdvancedRatiosData | null;
  advancedRatiosData?: string | null;
  assetAllocationData?: string | null;
  topHoldings?: WatchlistVroHolding[] | null;
  sectorAllocation?: WatchlistVroSector[] | null;
  athNav?: number | null;
  athDate?: string | null;
  athCorrectionPct?: number | null;
  athDaysDiff?: number | null;
  isLumpsumOpportunity?: boolean;
}

export interface PortfolioTransaction {
  id?: number;
  date: string;
  type: TransactionType;
  transactionType?: string;
  amount: number;
  units?: number;
  schemeId?: number;
  memberId?: number;
  folioNo?: string;
}

export interface RawTransaction {
  id: number;
  memberId: number | null;
  schemeId: number | null;
  folioNo: string | null;
  date: string;
  type: string;
  units: number;
  nav: number;
  amount: number;
  sourceReportId: number | null;
}

export interface VolatilityMeasures {
  alpha: number;
  sharpe: number;
  sortino: number;
  mean: number;
  beta: number;
  stdDev: number;
  ytm: number;
  modifiedDuration: number;
  avgMaturity: number;
  top5?: number;
  top20?: number;
  peRatio?: number;
  pbRatio?: number;
  rSquared?: number;
}

export interface FactsheetProfile {
  launchDate: string;
  corpusCr: number;
  expenseRatio: number;
  exitLoad: string;
  benchmarkName: string;
  benchmarkCode?: string;
  benchmarkFundName?: string;
}

export interface AssetAllocation {
  equity: number;
  debt: number;
  gold: number;
  globalEquity: number;
  other: number;
}

export interface FundHistoricalTxMarker {
  type: string;
  amount: number;
}

export interface FactsheetChartPoint {
  date: string;
  timestamp: number;
  fundNav: number;
  benchNav: number | null;
  fundReturn: number;
  benchReturn: number | null;
  txs?: FundHistoricalTxMarker[];
}

export interface AutoMapResult {
  schemeId: number;
  schemeName: string;
  status: AutoMapStatus;
  schemeCode: string | null;
  confidence: number | null;
  topMatches: { schemeCode: number; schemeName: string }[];
}

export interface ReportSummary {
  id: number;
  asOfDate: string;
  uploadedAt: string;
  filename: string;
  cagr: number | null;
  casId?: string | null;
}

export interface DashboardData {
  reportsList: ReportSummary[];
  selectedReport: ReportSummary | null;
  totals: {
    invested: number;
    currentValue: number;
    gain: number;
    absoluteReturn: number;
    portfolioXirr: number;
    benchmarkXirr: number;
    alpha: number;
    cagr?: number | null;
    benchmarkCagr?: number | null;
  };
  memberSummaries: {
    name: string;
    pan: string | null;
    invested: number;
    currentValue: number;
    gain: number;
    cagr: number;
    xirr: number;
    alpha: number;
    cagrDelta: number | null;
    xirrDelta: number | null;
    alphaDelta: number | null;
    currentValueDelta: number | null;
    investedDelta: number | null;
    address?: string | null;
    email?: string | null;
    mobile?: string | null;
    dematNominee?: string | null;
    dpId?: string | null;
    clientId?: string | null;
    dpName?: string | null;
    boSubStatus?: string | null;
    bsda?: string | null;
    rgess?: string | null;
    accountStatus?: string | null;
    frozenStatus?: string | null;
    boStatus?: string | null;
    nsdlId?: string | null;
    dob?: string | null;
    aadhaarStatus?: string | null;
    linkedBankName?: string | null;
    linkedBankIfsc?: string | null;
    linkedBankAccountNo?: string | null;
  }[];
  holdings: (HoldingDetails & { xirr: number; alpha: number })[];
  categoryAllocation: { name: string; value: number }[];
  capAllocation: { name: string; value: number }[];
  amcAllocation: { name: string; value: number }[];
  metricDeltas: {
    previousDate: string | null;
    portfolioXirr: number | null;
    benchmarkXirr: number | null;
    alpha: number | null;
    cagr: number | null;
    currentValueDiff: number | null;
    investedDiff: number | null;
  };
  timelineData: {
    date: string;
    invested: number;
    value: number;
    portfolioXirr: number;
    benchmarkXirr: number;
    alpha: number;
    cagr: number;
  }[];
  athData?: AthCorrectionData;
}

export interface OverviewHolding {
  id: number;
  schemeId: number | null;
  memberId: number | null;
  schemeName: string | null;
  category: string | null;
  schemeCodeApi: string | null;
  folioNo?: string | null;
  balanceUnits: number;
  purchaseNav: number;
  purchaseValue: number;
  currentNav: number;
  currentValue: number;
  dividend?: number | null;
  gain: number;
  holdingDays: number;
  absoluteReturn: number;
  cagr: number;
  comments: string | null;
  memberName: string | null;
  memberPan: string | null;
  asOfDate?: string | null;
  xirr?: number | null;
  alpha?: number | null;
  holdingType?: string;
  sector?: string | null;
  marketCap?: GrowwMarketCapData | null;
  assetAllocation?: GrowwAssetAllocationData | null;
  advancedRatios?: GrowwAdvancedRatiosData | null;
  advancedRatiosData?: string | null;
  assetAllocationData?: string | null;
}

export interface ParsedHolding {
  memberName: string;
  memberPan?: string | null;
  schemeName: string;
  category: string;
  folioNo: string;
  balanceUnits: number;
  purchaseNav: number;
  purchaseValue: number;
  currentNav: number;
  currentValue: number;
  dividend?: number | null;
  gain: number;
  holdingDays: number;
  absoluteReturn: number;
  cagr: number;
  comments?: string | null;
  isin?: string | null;
  annualisedReturn?: number | null;
}

export type FundTimeframe =
  "3m" | "6m" | "1y" | "3y" | "5y" | "10y" | "all" | "invDate" | "custom";

export interface SipMandateRow {
  id: number;
  memberId: number;
  memberName: string;
  schemeId: number;
  schemeName: string;
  category?: string | null;
  folioNo: string;
  monthlyAmount: number;
  monthlyHistory: Record<string, number>;
  startMonth: string | null;
  isActive: boolean;
  uploadedAt: string;
  sourceFile: string | null;
  firstTxDate?: string | null;
  holdingId?: number | null;
  txId?: number | null;
}

export interface ActionResult<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

export interface BullionRatesResponse {
  rates: BullionRates;
  chartData: ChartDataPoint[];
  isThrottled?: boolean;
  isStale?: boolean;
}

export interface TradingDayInfo {
  date: Date;
  dateKey: string; // YYYY-MM-DD
  dayLabel: string; // "Today", "Yesterday", "Fri, 14 Aug"
  formattedDate: string; // "Today (18 Aug 2026)" or "Fri, 14 Aug 2026"
}

export interface ReportTimelineHoldingRow {
  reportId: number;
  balanceUnits: number;
  purchaseValue: number;
  currentValue: number;
  holdingDays: number;
}

export interface PortfolioContextType {
  isGlobalRefreshing: boolean;
  lastUpdated: number | null;
  notifyDataUpdated: () => void;
  setGlobalRefreshing: (refreshing: boolean) => void;
}

export interface ChartSkeletonCardProps {
  title?: string;
  height?: string;
}
