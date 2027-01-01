import type { ReactNode } from "react";
import type { SortOrder } from "./tableSort";
import type { CapitalGainsTaxType, ExtendedTaxType } from "./taxHarvesting";

export type TransactionType = "BUY" | "SELL";
export type ExtendedTransactionType =
  "BUY" | "SELL" | "SIP" | "SWITCH_IN" | "SWITCH_OUT";

export interface TransactionRow {
  id: number;
  date: string;
  schemeName: string;
  category: string | null;
  folioNo: string | null;
  memberName: string;
  type: string;
  transactionType: string | null;
  units: number;
  nav: number;
  amount: number;
  stampDuty: number | null;
  stt: number | null;
  schemeId?: number | null;
  memberId?: number | null;
  holdingId?: number | null;
}

export type TransactionSortField =
  | "date"
  | "schemeName"
  | "category"
  | "memberName"
  | "type"
  | "transactionType"
  | "units"
  | "nav"
  | "amount"
  | "stampDuty"
  | "stt";

export const TRANSACTION_SORT_FIELDS: readonly TransactionSortField[] = [
  "date",
  "schemeName",
  "category",
  "memberName",
  "type",
  "transactionType",
  "units",
  "nav",
  "amount",
  "stampDuty",
  "stt",
] as const;

export interface TransactionSummaryMetrics {
  totalCount: number;
  totalBuyAmount: number;
  totalBuyCount: number;
  totalSellAmount: number;
  totalSellCount: number;
  netInflowAmount: number;
  totalStampDuty: number;
  totalStt: number;
}

export interface CashflowReconciliationSummary {
  investmentA: number;
  switchInB: number;
  switchOutC: number;
  redemptionD: number;
  divPayoutE: number;
  currentValueF: number;
  netGain: number;
  netInvestment: number;
}

export type TransactionsSearchParams = Record<
  string,
  string | string[] | undefined
>;

export interface TransactionsPageProps {
  searchParams: Promise<TransactionsSearchParams>;
}

interface TransactionFilterCount {
  name: string;
  count: number;
}

export interface TransactionsClientProps {
  transactions: TransactionRow[];
  totalRecords: number;
  totalFiltered: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: TransactionSummaryMetrics;
  reconciliation: CashflowReconciliationSummary;
  memberNames: string[];
  baseTypeCounts: { buy: number; sell: number };
  detailedTypeOptions: TransactionFilterCount[];
  categoryOptions: TransactionFilterCount[];
  taxCounts: { ltcg: number; stcg: number };
}

type TaxGainType = "LTCG" | "STCG" | "REDEEMED";

export type TaxStatusType = "STCG" | "LTCG" | "Redeemed" | "3Y Locked";

export interface TaxStatusCellProps {
  status: TaxStatusType;
  days?: number | null;
  title?: string;
  className?: string;
}

export type TaxGainFilter = "All" | "LTCG" | "STCG";

export interface TaxHorizonInfo {
  taxType: TaxGainType;
  holdingDays: number;
  isElssLocked: boolean;
  lockDaysRemaining: number;
  daysToLtcg: number;
}

export interface TaxHarvestingLot {
  id: string | number;
  schemeId: number | null;
  schemeName: string;
  category: string | null;
  memberName: string;
  folioNo: string | null;
  purchaseDate: string;
  holdingDays: number;
  units: number;
  purchaseNav: number;
  currentNav: number;
  investedAmount: number;
  currentValue: number;
  gainLossAmount: number;
  gainLossPct: number;
  cagr: number | null;
  taxType: CapitalGainsTaxType;
  isElssLocked: boolean;
  lockDaysRemaining: number;
  daysToLtcg: number;
  taxSavingPotential: number;
  estimatedTaxLiability: number;
  holdingType?: "equity" | "mutual_fund" | string;
  clientId?: string | null;
  symbol?: string;
  exitLoadPct?: number;
  exitLoadInr?: number;
  daysToLoadFree?: number;
  exitLoadText?: string | null;
  isMemberDeceased?: boolean;
}

export const TAX_HARVESTING_SORT_FIELDS = [
  "purchaseDate",
  "schemeName",
  "memberName",
  "holdingDays",
  "units",
  "purchaseNav",
  "currentNav",
  "investedAmount",
  "currentValue",
  "gainLossAmount",
  "gainLossPct",
  "cagr",
  "holdingType",
] as const;

export type TaxHarvestingSortField =
  (typeof TAX_HARVESTING_SORT_FIELDS)[number];

export interface RealizedSellLot {
  id: string | number;
  memberName: string;
  schemeName: string;
  category: string | null;
  folioNo: string | null;
  sellDate: string;
  purchaseDate: string;
  holdingDays: number;
  units: number;
  sellNav: number;
  purchaseNav: number;
  sellAmount: number;
  costBasis: number;
  realizedGain: number;
  realizedGainPct: number;
  cagr: number | null;
  taxType: ExtendedTaxType;
  isDebtFund?: boolean;
  transactionType: string;
  estimatedTax: number;
  schemeId?: number | null;
  txId?: number;
}

export interface MemberFyTaxSummary {
  memberName: string;
  memberId?: number | null;
  totalSellProceeds: number;
  totalSellUnits: number;
  totalCostBasis: number;
  realizedLtcgGain: number;
  realizedLtclLoss: number;
  netRealizedLtcg: number;
  ltcgExemptionLimit: number; // ₹1,25,000 per member per FY for Equity LTCG
  ltcgLimitUtilized: number; // Math.min(Math.max(0, netRealizedLtcg), 125000)
  ltcgLimitRemaining: number; // Math.max(0, 125000 - Math.max(0, netRealizedLtcg))
  ltcgLimitUtilizedPct: number;
  ltcgTaxPayable: number; // Math.max(0, netRealizedLtcg - 125000) * 0.125
  realizedStcgGain: number;
  realizedStclLoss: number;
  netRealizedStcg: number;
  stcgTaxPayable: number; // Math.max(0, netRealizedStcg) * 0.20
  realizedDebtGain: number; // Debt fund gains (taxed at slab rate / Sec 50AA)
  debtTaxPayable: number; // estimated slab rate tax
  totalNetGain: number; // netRealizedLtcg + netRealizedStcg + realizedDebtGain
  totalTaxPayable: number; // ltcgTaxPayable + stcgTaxPayable + debtTaxPayable
  sellTransactionCount: number;
  soldLots: RealizedSellLot[];
}

export interface CurrentFyTaxReport {
  financialYear: string;
  startDate: string;
  endDate: string;
  totalSellProceeds: number;
  totalCostBasis: number;
  totalRealizedLtcg: number;
  totalRealizedStcg: number;
  totalRealizedDebt: number;
  totalNetRealizedGain: number;
  totalLtcgExemptionLimit: number;
  totalLtcgLimitUtilized: number;
  totalLtcgLimitRemaining: number;
  totalLtcgLimitUtilizedPct: number;
  totalLtcgTaxPayable: number;
  totalStcgTaxPayable: number;
  totalDebtTaxPayable: number;
  totalTaxPayable: number;
  sellTransactionCount: number;
  members: MemberFyTaxSummary[];
  availableFinancialYears: string[];
}

export interface TaxHarvestingSummary {
  totalInvested: number;
  totalCurrentValue: number;
  totalGain: number;

  // LTCG vs STCG Split
  ltcgCurrentValue: number;
  ltcgInvested: number;
  ltcgGain: number;
  ltcgPct: number;

  stcgCurrentValue: number;
  stcgInvested: number;
  stcgGain: number;
  stcgPct: number;

  elssLockedCurrentValue: number;
  elssLockedCount: number;

  // 1.25L Exemption Progress (TGH)
  activeMemberCount?: number;
  deceasedMemberNames?: string[];
  ltcgExemptionLimit: number;
  harvestableLtcgGain: number;
  ltcgQuotaUsedPct: number;
  ltcgTaxFreeGainRemaining: number;
  potentialLtcgTaxSaved: number;

  // Tax Loss Harvesting (TLH)
  totalShortTermLoss: number;
  totalLongTermLoss: number;
  totalLossPotential: number;
  potentialTaxLossShield: number;

  // Lot Collections
  taxGainHarvestingLots: TaxHarvestingLot[];
  taxLossHarvestingLots: TaxHarvestingLot[];
  underperformingExitLots: TaxHarvestingLot[];
  highNavPruningLots?: TaxHarvestingLot[];
  allLots?: TaxHarvestingLot[];

  // Asset-type specific summaries
  stocksSummary?: {
    invested: number;
    currentValue: number;
    gain: number;
    ltcgGain: number;
    stcgGain: number;
    harvestableLtcg: number;
    totalLossPotential: number;
    potentialTaxLossShield: number;
  };
  fundsSummary?: {
    invested: number;
    currentValue: number;
    gain: number;
    ltcgGain: number;
    stcgGain: number;
    harvestableLtcg: number;
    totalLossPotential: number;
    potentialTaxLossShield: number;
  };

  // Realized SELL Transactions Tax & Exemption Reports
  currentFyTaxReport?: CurrentFyTaxReport;
  allFyTaxReports?: Record<string, CurrentFyTaxReport>;
}

export interface TaxHarvestingTabProps {
  summary?: TaxHarvestingSummary;
}

export type HarvestingSubView =
  "gains" | "losses" | "underperforming" | "high-nav-pruning" | "all";

export interface MemberFyRealizedTaxTrackerProps {
  currentFyTaxReport?: CurrentFyTaxReport;
  allFyTaxReports?: Record<string, CurrentFyTaxReport>;
  filterMember?: string;
}

export interface BaseTransactionLike {
  type: string;
  amount: number;
  transactionType?: string | null;
  stampDuty?: number | null;
  stt?: number | null;
}

export interface RawHoldingItem {
  id: number;
  schemeId: number | null;
  schemeName: string;
  category: string;
  memberName: string;
  folioNo: string;
  purchaseValue: number;
  currentValue: number;
  gain: number;
  cagr: number;
  holdingDays: number;
  balanceUnits?: number | null;
  purchaseNav?: number | null;
  currentNav?: number | null;
  holdingType?: "equity" | "mutual_fund" | string;
  clientId?: string | null;
  symbol?: string;
  isin?: string | null;
}

export interface RawTxItem {
  id: number;
  date: string;
  schemeName?: string | null;
  schemeCategory?: string | null;
  folioNo?: string | null;
  memberName?: string | null;
  type: string;
  transactionType?: string | null;
  units: number;
  nav: number;
  amount: number;
  schemeId?: number | null;
}

export interface ActiveBuyLot {
  id: number;
  date: string;
  schemeName: string;
  category?: string | null;
  folioNo: string;
  memberName: string;
  units: number;
  purchaseNav: number;
  amount: number;
  schemeId?: number | null;
}

export interface BuyQueueLot {
  id: number;
  date: string;
  schemeName: string;
  category: string | null;
  folioNo: string | null;
  memberName: string;
  units: number;
  nav: number;
  amount: number;
  transactionType?: string | null;
  schemeId?: number | null;
}

export interface RawTransactionWithMeta {
  id: number;
  schemeId: number | null;
  memberId: number | null;
  folioNo: string | null;
  date: string;
  type: string;
  transactionType: string | null;
  units: number;
  amount: number;
  nav: number;
  stt?: number | null;
  stampDuty?: number | null;
  schemeCategory: string | null;
  schemeName: string | null;
  schemeCodeApi: string | null;
  memberName: string | null;
  memberPan: string | null;
}

export interface FindTransactionsParams {
  memberId?: number;
  schemeId?: number;
  minDate?: string;
  maxDate?: string;
  folioNo?: string;
  order?: SortOrder;
  limit?: number;
}

export interface TransactionsHeaderBarProps {
  totalRecords: number;
  onOpenUploadModal: () => void;
}

export interface TransactionsSttBannerProps {
  showSttInfo: boolean;
  onToggleSttInfo: () => void;
}

export interface TransactionsCashflowReconciliationProps {
  reconciliation: CashflowReconciliationSummary;
}

export interface TransactionsSummaryHeroCardsProps {
  summary: TransactionSummaryMetrics;
}

export interface TransactionsToolbarProps {
  searchVal: string;
  onSearchChange: (val: string) => void;
  startDate: string;
  endDate: string;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onClearDate: () => void;
  onPresetRange: (preset: string) => void;
  onOpenFilterModal: () => void;
  activeFilterCount: number;
  memberFilter: string;
  taxFilter: TaxGainFilter;
  typeFilters: string[];
  categoryFilters: string[];
  sttFilter: string;
  onRemoveMemberFilter: () => void;
  onRemoveTaxFilter: () => void;
  onRemoveTypeFilter: (type: string) => void;
  onRemoveCategoryFilter: (category: string) => void;
  onRemoveSttFilter: () => void;
  onClearAllFilters: () => void;
}

export interface TransactionsFilterApplyPayload {
  member: string;
  types: string[];
  categories: string[];
  tax: TaxGainFilter;
  stt: TransactionSttFilter;
}

export interface TransactionsFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  memberFilter: string;
  memberOptions: { id: string; label: string }[];
  typeFilters: string[];
  typeOptions: { id: string; label: string; count?: number }[];
  categoryFilters: string[];
  categoryOptions: { id: string; label: string }[];
  taxFilter: TaxGainFilter;
  taxCounts: { ltcg: number; stcg: number };
  sttFilter: string;
  onApply: (filters: TransactionsFilterApplyPayload) => void;
}

export type TransactionSttFilter = "All" | "Charged" | "Zero";

export interface TransactionsTableProps {
  paginated: TransactionRow[];
  totalFiltered: number;
  page: number;
  totalPages: number;
  pageSize: number;
  onPageChange: (p: number) => void;
  onPageSizeChange: (s: number) => void;
  onSort: (field: TransactionSortField) => void;
  renderSortIcon: (field: TransactionSortField) => ReactNode;
  onResetFilters: () => void;
  onNavigateFund: (holdingId: number | string) => void;
}

export interface TransactionsTableRowProps {
  transaction: TransactionRow;
  onNavigateFund: (holdingId: number | string) => void;
}

export interface TransactionTaxStatusDetails {
  status: TaxStatusType;
  days: number;
  title: string;
}

export interface MemberFyRealizedTaxTrackerHeaderProps {
  financialYear: string;
  isCurrentFy: boolean;
  availableFys: string[];
  selectedFy: string;
  currentFyString?: string;
  onFyChange: (newFy: string) => void;
  debtTaxRatePct: number;
  onDebtTaxRateChange: (ratePct: number) => void;
}

export interface MemberFyRealizedTaxHeroCardsProps {
  activeReport: CurrentFyTaxReport;
  showTaxBreakdownModal: boolean;
  onToggleTaxBreakdownModal: () => void;
}

export interface MemberFyRealizedTaxBreakdownModalProps {
  isOpen: boolean;
  debtTaxRatePct: number;
}

export interface MemberFyRealizedTaxMemberCardProps {
  member: MemberFyTaxSummary;
  financialYear: string;
  debtTaxRatePct: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
}

export interface ExistingTxItem {
  id: number;
  memberId: number | null;
  schemeId: number | null;
  folioNo: string | null;
  date: string;
  type?: string | null;
  transactionType?: string | null;
  units: number;
  nav: number;
  amount: number;
  sourceReportId?: number | null;
}
