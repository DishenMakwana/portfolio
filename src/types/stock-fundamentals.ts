export interface StockShareholdingEntry {
  promoters: number;
  fii: number;
  dii: number;
  retail: number;
  quarter?: string;
}

export interface StockFundamentalsData {
  id?: number;
  symbol: string;
  searchId?: string | null;
  displayName?: string | null;
  industryName?: string | null;
  logoUrl?: string | null;
  foundedYear?: string | null;
  managingDirector?: string | null;
  businessSummary?: string | null;

  // 10 Key Fundamentals
  marketCap?: string | null;
  marketCapCategory?: string | null;
  peRatio?: number | null;
  pbRatio?: number | null;
  industryPe?: number | null;
  debtToEquity?: number | null;
  roe?: number | null;
  eps?: number | null;
  dividendYield?: number | null;
  bookValue?: number | null;
  faceValue?: number | null;

  // Financial Growth
  revenueGrowth1Y?: string | null;
  revenueGrowth3Y?: string | null;
  profitGrowth1Y?: string | null;
  profitGrowth3Y?: string | null;

  // EBITDA & Operating Profitability (Screener.in, INR Crores)
  ebitdaTtm?: number | null;
  ebitdaMargin?: number | null;
  ebitdaGrowth1Y?: string | null;
  ebitdaGrowth3Y?: string | null;
  roce?: number | null;

  // 52-Week Price Range
  yearHigh?: number | null;
  yearLow?: number | null;

  // Institutional Ownership Breakdown
  shareholding?: StockShareholdingEntry | null;
  shareholdingData?: string | null;

  lastScrapedAt?: string | Date | null;
}
