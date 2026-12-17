import type fastq from "fastq";
import type { OverviewHolding } from "@/types/portfolio";
import type { SortOrder } from "@/types/tableSort";
import type { QueueJobHistoryEntry } from "@/types/queueMonitor";
import { Wallet } from "lucide-react";

export const OVERVIEW_COLORS = [
  "#10b981",
  "#8b5cf6",
  "#3b82f6",
  "#ec4899",
  "#f59e0b",
  "#14b8a6",
  "#ef4444",
];

export const OVERVIEW_BG_CLASSES = [
  "bg-teal-600",
  "bg-violet-500",
  "bg-blue-500",
  "bg-pink-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-red-500",
];

export const OVERVIEW_GRAD_CLASSES = [
  "from-teal-600 to-blue-500",
  "from-violet-500 to-pink-500",
  "from-blue-500 to-amber-500",
  "from-pink-500 to-emerald-500",
  "from-amber-500 to-red-500",
  "from-emerald-500 to-teal-600",
  "from-red-500 to-violet-500",
];

export interface OverviewTabProps {
  totals: {
    currentValue: number;
    invested: number;
    gain: number;
    absoluteReturn: number;
    portfolioXirr: number;
    benchmarkXirr: number;
    alpha: number;
    cagr?: number | null;
    benchmarkCagr?: number | null;
  };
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
  }[];
  categoryAllocation: { name: string; value: number }[];
  amcAllocation: { name: string; value: number }[];
  capAllocation: { name: string; value: number }[];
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
    accountStatus?: string | null;
  }[];
  holdings: OverviewHolding[];
  athData?: AthCorrectionData;
  reportId?: number;
}

export interface AthCorrectionMetric {
  title: string;
  currentValue: number;
  currentDate: string;
  athValue: number;
  athDate: string;
  dayDiff: number;
  diff: number;
  diffPercent: number;
  isCurrency: boolean;
  subtitle?: string;
}

export interface AthCorrectionData {
  totalInvestment: AthCorrectionMetric;
  currentValue: AthCorrectionMetric;
  gain: AthCorrectionMetric;
  niftyIndex: AthCorrectionMetric;
}

export interface MaterializedAthRow extends Record<string, unknown> {
  schemeCode: string;
  athNav: number;
  athDate: string;
}

export type MvNavSource = "mf" | "zerodha" | "msfl" | "benchmark" | "watchlist";

export type MvRefreshScope =
  | "mf_holdings_upload"
  | "mf_tx_upload"
  | "zerodha_holdings_upload"
  | "zerodha_tx_upload"
  | "msfl_holdings_upload"
  | "nav_sync"
  | "full";

export interface MvRefreshQueueStatus {
  isRefreshing: boolean;
  activeScope: MvRefreshScope | null;
  queuedScopes: MvRefreshScope[];
  lastCompletedAt: string | null;
  lastError: string | null;
}

export interface MvRefreshMetadataRow {
  viewName: string;
  lastRefreshedAt: string;
  lastDurationMs: number;
  rowCount: number;
  triggerSource: string;
  status: string;
}

export interface MvRefreshStatusResponse {
  queue: MvRefreshQueueStatus;
  views: MvRefreshMetadataRow[];
}

export interface MvRefreshState {
  timer: ReturnType<typeof setTimeout> | null;
  inFlight: Promise<void> | null;
  pendingAfterInFlight: boolean;
}

export interface MvRefreshQueueTask {
  scope: MvRefreshScope;
  triggerSource: string;
  onComplete?: () => Promise<void>;
}

export interface MvRefreshQueueHolder {
  queue: fastq.queueAsPromised<MvRefreshQueueTask>;
  activeScope: MvRefreshScope | null;
  queuedScopes: MvRefreshScope[];
  lastCompletedAt: string | null;
  lastError: string | null;
  recentJobs: QueueJobHistoryEntry[];
}

export interface Scheme52WeekRangeRow extends Record<string, unknown> {
  source?: MvNavSource;
  schemeCode: string;
  high52wNav: number;
  high52wDate: string;
  low52wNav: number | null;
  low52wDate: string | null;
  athNav: number;
  athDate: string;
}

export interface LatestNavMvRow extends Record<string, unknown> {
  source: MvNavSource;
  schemeCode: string;
  latestNav: number;
  latestDate: string;
  prevNav: number | null;
  prevDate: string | null;
  oneDayChangePct: number | null;
  firstNav: number;
  firstNavDate: string;
  totalPoints: number;
}

export interface TrailingReturnsMvRow extends Record<string, unknown> {
  source: MvNavSource;
  schemeCode: string;
  latestNav: number;
  latestDate: string;
  return1m: number | null;
  return3m: number | null;
  return6m: number | null;
  return1y: number | null;
  cagr3y: number | null;
  cagr5y: number | null;
  cagrSi: number | null;
}

export interface AdvancedRatiosMvRow extends Record<string, unknown> {
  source: MvNavSource;
  schemeCode: string;
  mean: number;
  stdDev: number;
  beta: number;
  alpha: number;
  sharpe: number;
  sortino: number;
}

export interface HoldingMetricsMvRow extends Record<string, unknown> {
  source: MvNavSource;
  reportId: number;
  holdingKey: string;
  memberId: number | null;
  schemeId: number | null;
  schemeCode: string;
  folioNo: string | null;
  holdingType: string;
  benchmarkCode: string;
  asOfDate: string;
  investedValue: number;
  currentValue: number;
  gain: number;
  absoluteReturn: number;
  holdingDays: number;
  annualisedCagr: number;
  portfolioXirr: number;
  benchmarkCagr: number | null;
  benchmarkXirr: number | null;
  alpha: number;
  athNav: number | null;
  athDate: string | null;
  athCorrectionPct: number | null;
  high52wNav: number | null;
  low52wNav: number | null;
}

export interface PortfolioSummaryMvRow extends Record<string, unknown> {
  source: MvNavSource;
  reportId: number;
  memberId: number;
  asOfDate: string;
  activeCount: number;
  investedValue: number;
  currentValue: number;
  gain: number;
  absReturnPct: number;
  weightedHoldingDays: number;
  derivedCagr: number;
  portfolioXirr: number;
  benchmarkXirr: number;
  alpha: number;
}

export interface AllocationBreakdownMvRow extends Record<string, unknown> {
  source: MvNavSource;
  reportId: number;
  dimension: "category" | "amc" | "market_cap" | "sector";
  bucketName: string;
  holdingCount: number;
  investedValue: number;
  currentValue: number;
  gain: number;
  absReturnPct: number;
  weightPct: number;
}

export interface PortfolioRiskMetricsMvRow extends Record<string, unknown> {
  source: MvNavSource;
  reportId: number;
  segment: "all" | "stock" | "mutual_fund";
  instrumentCount: number;
  totalValue: number;
  mean: number;
  stdDev: number;
  beta: number;
  alpha: number;
  sharpe: number;
  sortino: number;
  weightedCagr: number;
}

export interface FyPerformanceMvRow extends Record<string, unknown> {
  source: MvNavSource;
  fyLabel: string;
  startDate: string;
  endDate: string;
  openingInvested: number;
  openingValuation: number;
  fyInvested: number;
  fySold: number;
  closingValuation: number;
  netGain: number;
  absReturn: number;
  fyXirr: number;
  fyCagr: number;
  benchmarkCagr: number;
}

export interface AuditReconciliationMvRow extends Record<string, unknown> {
  source: MvNavSource;
  reportId: number;
  memberId: number;
  schemeId: number;
  folioNo: string;
  snapshotUnits: number;
  ledgerUnits: number;
  unitDiff: number;
  status: "MATCHED" | "MISMATCH" | "MISSING_TX";
}

export interface RollingSeriesMvRow extends Record<string, unknown> {
  source: MvNavSource;
  schemeCode: string;
  horizon: "1y" | "3y" | "5y";
  endDate: string;
  endNav: number;
  startNav: number;
  rollingCagr: number;
}

export interface RollingSummaryMvRow extends Record<string, unknown> {
  source: MvNavSource;
  schemeCode: string;
  horizon: "1y" | "3y" | "5y";
  totalObservations: number;
  avgReturn: number;
  medianReturn: number;
  minReturn: number;
  maxReturn: number;
  positivePct: number;
  above12Pct: number;
  above15Pct: number;
}

export interface TaxHarvestingLotMvRow extends Record<string, unknown> {
  source: MvNavSource;
  txId: number;
  memberId: number;
  memberName: string;
  schemeId: number;
  schemeName: string;
  schemeCode: string;
  category: string;
  folioNo: string;
  txDate: string;
  holdingDays: number;
  originalUnits: number;
  remainingUnits: number;
  buyNav: number;
  currentNav: number;
  costValue: number;
  currentValue: number;
  unrealizedGain: number;
  taxType: "STCG" | "LTCG";
}

export interface NiftyTrajectoryMvRow extends Record<string, unknown> {
  source: MvNavSource;
  reportId: number;
  pointDate: string;
  investedValue: number;
  portfolioValue: number;
  niftyNav: number;
  portfolioReturnPct: number;
  niftyReturnPct: number;
  alphaSpreadPct: number;
}

export interface SwitchAdvisorMvRow extends Record<string, unknown> {
  source: MvNavSource;
  reportId: number;
  schemeId: number;
  schemeCode: string;
  schemeName: string;
  category: string;
  investedValue: number;
  currentValue: number;
  holdingDays: number;
  tenureBucket: "chronic" | "medium" | "recent";
  portfolioXirr: number;
  benchmarkXirr: number | null;
  alpha: number;
  return1y: number | null;
  cagr3y: number | null;
  cagr5y: number | null;
  topPeerCode: string | null;
  topPeerName: string | null;
  topPeerCagr: number | null;
}

export interface OverviewAthCorrectionCardsProps {
  athData: AthCorrectionData;
  reportIdParam: string;
}

export interface MetricCardConfig {
  metric: AthCorrectionMetric;
  icon: typeof Wallet;
  iconBg: string;
  iconColor: string;
  borderColor: string;
  hoverBorder: string;
  gradFrom: string;
  valueColor: string;
  athColor: string;
  href: string;
}

export interface CustomTooltipItem {
  name: string;
  value: number;
  dataKey?: string;
}

export interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipItem[];
  label?: string;
}

export interface PageProps {
  searchParams: Promise<{ reportId?: string }>;
}

export interface OverviewHeroCardsProps {
  totals: OverviewTabProps["totals"];
  topFund: OverviewHolding | undefined;
  worstFund: OverviewHolding | undefined;
  insights: {
    weightedCagr: number | null;
  };
  benchmarkLabel: string;
  mfCagrDelta: number | null;
  metricDeltas: {
    currentValueDiff: number | null;
    investedDiff: number | null;
  };
  reportIdParam: string;
}

export interface OverviewBenchmarkCardsProps {
  totals: OverviewTabProps["totals"];
  metricDeltas: OverviewTabProps["metricDeltas"];
  benchmarkLabel: string;
  mfCagrDelta: number | null;
  cagrAlpha: number | null;
  avgHoldingDays?: number | null;
}

export interface OverviewGrowthChartProps {
  timelineData: OverviewTabProps["timelineData"];
  totals: OverviewTabProps["totals"];
  metricDeltas: OverviewTabProps["metricDeltas"];
}

export interface OverviewXirrChartProps {
  timelineData: OverviewTabProps["timelineData"];
}

export interface OverviewAllocationPanelsProps {
  categoryAllocation: OverviewTabProps["categoryAllocation"];
  amcAllocation: OverviewTabProps["amcAllocation"];
  totals: OverviewTabProps["totals"];
  taxEstimate: {
    ltcgEstimate: number;
    stcgEstimate: number;
    totalTaxEstimate: number;
    taxableLtcg?: number;
  };
  metricDeltas: OverviewTabProps["metricDeltas"];
}

export type InvestorSortField =
  "name" | "invested" | "currentValue" | "gain" | "cagr" | "xirr" | "alpha";

export const INVESTOR_SORT_FIELDS = [
  "name",
  "invested",
  "currentValue",
  "gain",
  "cagr",
  "xirr",
  "alpha",
] as const;

export type CategoryPerformanceSortField = "name" | "value" | "absReturn";

export const CATEGORY_PERFORMANCE_SORT_FIELDS = [
  "name",
  "value",
  "absReturn",
] as const;

export interface OverviewMemberAndSubCategorySectionProps {
  memberSummaries: OverviewTabProps["memberSummaries"];
  totalCurrentValue: number;
  capAllocation: OverviewTabProps["capAllocation"];
  diversityInsights: {
    categoryCount: number;
    amcCount: number;
    schemeCount: number;
  };
  concentrationInsights: {
    topCategory: string;
    categoryPct: number;
    topAmc: string;
    amcPct: number;
    avgDays: number;
  };
  topFund: OverviewHolding | undefined;
  worstFund: OverviewHolding | undefined;
  holdings?: OverviewHolding[];
  sortField: InvestorSortField;
  sortOrder: SortOrder;
  toggleSort: (field: InvestorSortField) => void;
  renderSortIcon: (field: InvestorSortField) => React.ReactNode;
}

export interface AthCalculationInput {
  currentInvested: number;
  currentValue: number;
  currentGain: number;
  currentDate: string; // ISO or date string
  maxInvested: { value: number; date: string };
  maxValue: { value: number; date: string };
  maxGain: { value: number; date: string };
  currentNifty: { nav: number; date: string };
  maxNifty: { nav: number; date: string };
}

interface AthPoint {
  athNav: number;
  athDate: string;
}

export type AthNavMap = Map<string, AthPoint>;

export interface AthMapCacheEntry {
  map: AthNavMap;
  timestamp: number;
}

export interface NiftyAthCacheEntry {
  data: {
    maxNifty: { nav: number; date: string };
    currentNifty: { nav: number; date: string };
  };
  timestamp: number;
}

export interface CardErrorBoundaryProps {
  title?: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export interface CardErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export interface OverviewCategoryDonutPanelProps {
  categoryAllocation: { name: string; value: number }[];
  totalCurrentValue: number;
}

export interface OverviewAmcExposurePanelProps {
  amcAllocation: { name: string; value: number }[];
  totalCurrentValue: number;
}

export interface OverviewCapitalGainsCardProps {
  taxEstimate: {
    ltcgEstimate: number;
    stcgEstimate: number;
    totalTaxEstimate: number;
    taxableLtcg?: number;
  };
}

export interface OverviewXirrBenchmarkCardProps {
  portfolioXirr: number;
  benchmarkXirr: number;
  alpha: number;
  metricDeltas: {
    portfolioXirr: number | null;
    benchmarkXirr: number | null;
    alpha: number | null;
  };
}

export interface OverviewInvestorAllocationTableProps {
  sortedMembers: OverviewTabProps["memberSummaries"];
  totalCurrentValue: number;
  toggleSort: (field: InvestorSortField) => void;
  renderSortIcon: (field: InvestorSortField) => React.ReactNode;
}

export interface OverviewPortfolioHealthCardProps {
  fundCount: number;
  status: string;
  statusColor: string;
  concentrationInsights: {
    topCategory: string;
    categoryPct: number;
    topAmc: string;
    amcPct: number;
    avgDays: number;
  };
  topFund?: OverviewHolding;
  worstFund?: OverviewHolding;
}

export interface OverviewCategoryBreakdownTableProps {
  sortedSubCats: OverviewTabProps["capAllocation"];
  totalCurrentValue: number;
  categoryPerfMap: Map<string, number>;
  toggleCatSort: (field: CategoryPerformanceSortField) => void;
  renderCatSortIcon: (field: CategoryPerformanceSortField) => React.ReactNode;
}

export interface OverviewCategoryStructureCardProps {
  diversityInsights: {
    categoryCount: number;
    amcCount: number;
  };
  topMember?: OverviewTabProps["memberSummaries"][0];
  topMemberPct: number;
  topCategoryPerf: { name: string; absReturn: number } | null;
  worstCategoryPerf: { name: string; absReturn: number } | null;
}

export interface OverviewCategoryAggregateItem {
  name: string;
  invested: number;
  value: number;
  gain: number;
}
