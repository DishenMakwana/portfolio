import type { FactsheetProfile, AssetAllocation } from "./portfolio";

export interface NavPoint {
  date: string;
  nav: string;
}

export interface ParsedNavPoint {
  date: Date;
  nav: number;
}

export interface HistoricalNavPoint {
  date: string;
  nav: number;
}

export interface BenchmarkPreParsedPoint {
  time: number;
  nav: number;
}

export interface AlphaCalculationCacheItem {
  portfolioXirr: number;
  benchmarkXirr: number;
  benchmarkCagrSinceInception: number;
  alpha: number;
}

export interface FactsheetMetaCacheItem {
  profile: FactsheetProfile;
  allocation: AssetAllocation;
}

export interface CagrHoldingInput {
  purchaseValue: number;
  currentValue: number;
  holdingDays: number;
}
