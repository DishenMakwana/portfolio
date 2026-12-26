import type { Range52WeekMetrics } from "@/types/fund-details";

export interface BullionRates {
  asOfDate: string;
  gold: {
    "24K": number;
    "22K": number;
    "18K": number;
    change: number;
  };
  silver: {
    "999": number;
    "925": number;
    "800": number;
    change: number;
  };
  platinum: {
    PT950: number;
    PT900: number;
    PT850: number;
    change: number;
  };
}

export interface ChartDataPoint {
  date: string;
  timestamp?: number;
  Gold: number;
  Silver: number;
  Platinum: number;
}

export type BullionDateYearFormat = "numeric" | "2-digit";
type BullionPriceKey = "Gold" | "Silver" | "Platinum";

export interface BullionPriceTrend {
  label: string;
  priceKey: BullionPriceKey;
}

export interface BullionCache {
  rates: BullionRates | null;
  chartData: ChartDataPoint[] | null;
  lastFetched: number;
}

interface YahooChartMeta {
  regularMarketPrice?: number;
  chartPreviousClose?: number;
  previousClose?: number;
}

export interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: YahooChartMeta;
    }>;
  };
}

export interface BinanceTickerResponse {
  symbol: string;
  price: string;
}

export interface FxRatesResponse {
  result?: string;
  rates?: Record<string, number>;
}

export interface BullionClientProps {
  initialRates: BullionRates;
  initialChartData: ChartDataPoint[];
}

export interface CustomChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
  }>;
  label?: string;
}

export interface PriceCardItemProps {
  title: string;
  value: number;
  change: number;
  decimals: number;
  valueDecimals?: number;
}

interface BullionAthMetric {
  title: string;
  purity: string;
  unit: string;
  currentValue: number;
  currentDate: string;
  athValue: number;
  athDate: string;
  dayDiff: number;
  diff: number;
  diffPercent: number;
  subtitle: string;
}

export interface BullionAthData {
  gold24K: BullionAthMetric;
  gold22K: BullionAthMetric;
  silver999: BullionAthMetric;
  platinumPT950: BullionAthMetric;
}

export interface BullionAthCorrectionCardsProps {
  athData: BullionAthData;
  onSelectMetal?: (metal: BullionMetal, purity: string) => void;
}

export const BULLION_METALS = {
  GOLD: "Gold",
  SILVER: "Silver",
  PLATINUM: "Platinum",
} as const;

export type BullionMetal = (typeof BULLION_METALS)[keyof typeof BULLION_METALS];

export const BULLION_PRICE_TRENDS: Record<BullionMetal, BullionPriceTrend> = {
  [BULLION_METALS.GOLD]: {
    label: "24K Gold /g without tax",
    priceKey: "Gold",
  },
  [BULLION_METALS.SILVER]: {
    label: "999 Fine Silver /g without tax",
    priceKey: "Silver",
  },
  [BULLION_METALS.PLATINUM]: {
    label: "PT950 Platinum /g without tax",
    priceKey: "Platinum",
  },
};

export const GOLD_PURITIES = {
  K24: "24K",
  K22: "22K",
  K18: "18K",
} as const;

export const SILVER_PURITIES = {
  P999: "999",
  P925: "925",
  P800: "800",
} as const;

export const PLATINUM_PURITIES = {
  PT950: "PT950",
  PT900: "PT900",
  PT850: "PT850",
} as const;

export const GST_TYPES = {
  INCL: "Incl",
  EXCL: "Excl",
} as const;

export type GstType = (typeof GST_TYPES)[keyof typeof GST_TYPES];

export const TIMEFRAMES = {
  TF_7D: "7D",
  TF_30D: "30D",
  TF_3M: "3M",
  TF_6M: "6M",
  TF_1Y: "1Y",
  TF_CUSTOM: "Custom",
} as const;

export type Timeframe = (typeof TIMEFRAMES)[keyof typeof TIMEFRAMES];

export interface BullionHistoryDbRecord {
  id?: number;
  date: string;
  timestamp: number;
  goldPrice: number;
  silverPrice: number;
  platinumPrice: number;
}

export interface BullionCardConfig {
  metric: BullionAthMetric;
  metal: BullionMetal;
  purity: string;
  icon: React.ElementType;
}

export interface BullionChartLabelBadgeProps {
  viewBox?: { x?: number; y?: number };
  value?: string;
}

export interface BullionCity {
  id: string;
  name: string;
  offset: number;
}

export interface BullionHeaderToolbarProps {
  asOfDate: string;
  selectedCity: BullionCity;
  isRefreshing: boolean;
  onRefresh: () => Promise<void>;
  onSelectCity: (city: BullionCity) => void;
}

export interface BullionMetalTabsProps {
  selectedTab: BullionMetal;
  onSelectTab: (tab: BullionMetal) => void;
}

export interface BullionPriceCardsProps {
  selectedTab: BullionMetal;
  rates: BullionRates;
  selectedCity: BullionCity;
}

export interface BullionCalculatorProps {
  selectedTab: BullionMetal;
  purity: string;
  weight: number;
  makingCharges: number;
  gstType: GstType;
  baseValue: number;
  makingChargesVal: number;
  gstValue: number;
  totalAmount: number;
  onPurityChange: (purity: string) => void;
  onWeightChange: (weight: number) => void;
  onMakingChargesChange: (charges: number) => void;
  onGstTypeChange: (gst: GstType) => void;
}

export interface BullionBudgetEstimatorProps {
  selectedTab: BullionMetal;
  purity: string;
  budget: number;
  calculatedWeight: number | null;
  onBudgetChange: (budget: number) => void;
  onCalculate: () => void;
}

interface BullionPeriodHighLow {
  highPt: { date: string; Price: number };
  lowPt: { date: string; Price: number };
  highReturnPct: number;
  lowReturnPct: number;
  rangePct: number;
  priceDiff: number;
  daysApart: number;
}

export interface BullionTrendChartProps {
  selectedTab: BullionMetal;
  timeframe: Timeframe;
  showHighLow: boolean;
  chartData: Array<{ date: string; Price: number }>;
  selectedPriceTrend: BullionPriceTrend;
  periodHighLow: BullionPeriodHighLow | null;
  customStartDate: string;
  customEndDate: string;
  onTimeframeChange: (tf: Timeframe) => void;
  onToggleHighLow: () => void;
  onApplyCustomDateRange: (start: string, end: string) => void;
  onResetCustomDateRange: () => void;
}

export interface Bullion52WeekRangeData {
  gold: Range52WeekMetrics | null;
  silver: Range52WeekMetrics | null;
  platinum: Range52WeekMetrics | null;
}

export interface BullionRange52WeekCardProps {
  rangeData: Bullion52WeekRangeData;
  activeMetal: BullionMetal;
  selectedCity: BullionCity;
}
