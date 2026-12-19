export type JourneyTimeframeFilter =
  | "this_month"
  | "1m"
  | "3m"
  | "6m"
  | "1y"
  | "current_fy"
  | "last_fy"
  | "inception"
  | "custom";

export interface JourneyTimeframeOption {
  key: JourneyTimeframeFilter;
  label: string;
}

export const JOURNEY_TIMEFRAME_OPTIONS: readonly JourneyTimeframeOption[] = [
  { key: "this_month", label: "This Month" },
  { key: "1m", label: "1 Month" },
  { key: "3m", label: "3 Month" },
  { key: "6m", label: "6 Month" },
  { key: "1y", label: "1 Year" },
  { key: "current_fy", label: "Current FY" },
  { key: "last_fy", label: "Last FY" },
  { key: "inception", label: "Since Inception" },
  { key: "custom", label: "Custom" },
] as const;

export interface JourneyChartPoint {
  date: string;
  displayDate: string;
  marketValue: number;
  netInvestment: number;
}

interface JourneyChartTooltipPayloadItem {
  name: string;
  value: number;
  color: string;
  payload: JourneyChartPoint;
}

export interface JourneyChartTooltipProps {
  active?: boolean;
  payload?: JourneyChartTooltipPayloadItem[];
  label?: string;
}

export interface JourneyLedgerMetrics {
  ob: number;
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  g: number;
  h: number;
  gainPct: number;
}

export interface InvestmentJourneyData {
  points: JourneyChartPoint[];
  ledger: JourneyLedgerMetrics;
  startDate: string;
  endDate: string;
  activeFilter: JourneyTimeframeFilter;
  minDate: string;
  maxDate: string;
  allTransactionsCount: number;
}

export interface JourneyTabProps {
  initialData?: InvestmentJourneyData | null;
}

export interface JourneyChartProps {
  points: JourneyChartPoint[];
  activeFilter: JourneyTimeframeFilter;
  startDate?: string;
  endDate?: string;
}

export interface JourneySnapshotLedgerProps {
  ledger: JourneyLedgerMetrics;
}

export interface JourneyFilterToolbarProps {
  activeFilter: JourneyTimeframeFilter;
  onFilterChange: (filter: JourneyTimeframeFilter) => void;
  customStartDate: string;
  customEndDate: string;
  onCustomDateChange: (start: string, end: string) => void;
  minDate: string;
  maxDate: string;
}

export interface JourneyHeaderSummaryProps {
  currentValue: number;
  netInvestment: number;
  periodGain: number;
  periodGainPct: number;
  startDate?: string;
  endDate?: string;
}

export interface JourneyCustomDateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (start: string, end: string) => void;
  currentStart: string;
  currentEnd: string;
  minDate: string;
  maxDate: string;
}

export interface JourneyLedgerCardItem {
  id: "ob" | "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h";
  tag: string;
  title: string;
  formula?: string;
  value: number;
  badgeBg: string;
  badgeText: string;
  isHighlight?: boolean;
  highlightType?: "positive" | "negative" | "neutral";
  percentage?: number;
}

export interface SchemeNavPoint {
  date: string;
  nav: number;
}

export type JourneyLedgerViewMode = "flow" | "grid";

interface JourneyLedgerItemDetail {
  label: string;
  description: string;
  code: string;
  value: number;
}

export interface JourneyLedgerSummary {
  openingBalance: number;
  totalInflows: number;
  totalOutflows: number;
  netInvestment: number;
  marketGain: number;
  marketGainPct: number;
  closingBalance: number;
  inflowItems: JourneyLedgerItemDetail[];
  outflowItems: JourneyLedgerItemDetail[];
}

export interface JourneyReportItem {
  id: number;
  asOfDate: string;
}

export interface CachedJourneyEntry {
  data: InvestmentJourneyData;
  timestamp: number;
}
