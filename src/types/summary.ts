import type { ReportRef } from "@/types/upload-tracker";

export interface SummaryTransactionItem {
  id: number;
  date: string;
  type: string;
  transactionType: string;
  units: number;
  nav: number;
  amount: number;
}

export interface SummaryLotItem {
  id: number;
  date: string;
  sellDate?: string;
  type: string;
  transactionType: string;
  units: number;
  purchaseNav: number;
  currentNav: number;
  sellNav?: number;
  purchaseAmount: number;
  currentValue: number;
  redemptionAmount?: number;
  gain: number;
  holdingDays: number;
  absReturn: number;
  cagr: number;
  xirr: number;
  isRealized: boolean;
}

export interface SummaryHoldingItem {
  holdingId: number;
  memberId: number;
  memberName: string;
  memberPan: string | null;
  schemeId: number;
  schemeName: string;
  assetClass: string;
  folioNo: string;
  purchaseAmount: number;
  switchInAmount: number;
  redemptionAmount: number;
  switchOutAmount: number;
  currentValue: number;
  realizedGain: number;
  unrealizedGain: number;
  totalGain: number;
  xirr: number;
  absReturn: number;
  balanceUnits: number;
  isSold: boolean;
  isZeroBalance: boolean;
  transactions: SummaryTransactionItem[];
  activeLots?: SummaryLotItem[];
  realizedLots?: SummaryLotItem[];
}

export interface SummaryCategoryGroup {
  assetClass: string;
  holdings: SummaryHoldingItem[];
  totalPurchase: number;
  totalSwitchIn: number;
  totalRedemption: number;
  totalSwitchOut: number;
  totalCurrentValue: number;
  totalRealizedGain: number;
  totalUnrealizedGain: number;
  totalGain: number;
  xirrPct: number;
  absReturnPct: number;
}

export interface SummaryMemberGroup {
  memberId: number;
  memberName: string;
  memberPan: string | null;
  isDeceased: boolean;
  categories: SummaryCategoryGroup[];
  totalPurchase: number;
  totalSwitchIn: number;
  totalRedemption: number;
  totalSwitchOut: number;
  totalCurrentValue: number;
  totalRealizedGain: number;
  totalUnrealizedGain: number;
  totalGain: number;
  xirrPct: number;
  absReturnPct: number;
}

export interface SummaryRawMemberGroup {
  memberId: number;
  memberName: string;
  memberPan: string | null;
  isDeceased: boolean;
  holdings: SummaryHoldingItem[];
}

export interface PortfolioSummaryTotals {
  totalPurchase: number;
  totalSwitchIn: number;
  totalRedemption: number;
  totalSwitchOut: number;
  totalCurrentValue: number;
  totalRealizedGain: number;
  totalUnrealizedGain: number;
  totalGain: number;
  xirrPct: number;
  absReturnPct: number;
  memberCount: number;
  schemeCount: number;
  folioCount: number;
}

export interface FilteredPortfolioSummaryTotals {
  totalPurchase: number;
  totalSwitchIn: number;
  totalRedemption: number;
  totalSwitchOut: number;
  totalCurrent: number;
  totalRealized: number;
  totalUnrealized: number;
  totalGain: number;
  xirrPct: number;
  absReturnPct: number;
  folioCount: number;
}

export interface PortfolioSummaryData {
  members: SummaryMemberGroup[];
  summary: PortfolioSummaryTotals;
  asOfDate: string;
  reportId: number;
  reportsList: ReportRef[];
  selectedReport?: ReportRef;
}

export interface PortfolioSummaryHeroCardsProps {
  summary: FilteredPortfolioSummaryTotals;
}

export interface PortfolioSummaryClientProps {
  data: PortfolioSummaryData;
}

export interface SummaryMemberSectionProps {
  member: SummaryMemberGroup;
  expandedFolios: Record<string, boolean>;
  onToggleFolio: (key: string) => void;
}

export interface SummaryCategorySectionProps {
  category: SummaryCategoryGroup;
  memberName: string;
  expandedFolios: Record<string, boolean>;
  onToggleFolio: (key: string) => void;
}

export interface SummaryHoldingRowGroupProps {
  holding: SummaryHoldingItem;
  rowKey: string;
  isExpanded: boolean;
  onToggle: () => void;
}

export interface PortfolioSummaryFiltersProps {
  searchQuery: string;
  selectedMember: string;
  membersList: string[];
  onSearchChange: (query: string) => void;
  onMemberChange: (member: string) => void;
}

export interface PortfolioSummaryTableProps {
  filteredData: SummaryMemberGroup[];
  summary: FilteredPortfolioSummaryTotals;
  expandedFolios: Record<string, boolean>;
  hasActiveFilters: boolean;
  onToggleFolio: (key: string) => void;
  onClearFilters: () => void;
}

export type SummarySoaTab = "lots" | "realized" | "ledger";

export interface SummarySoaStatementDrawerProps {
  holding: SummaryHoldingItem;
  isExpanded: boolean;
}

export interface SummaryPageProps {
  searchParams: Promise<{
    reportId?: string;
  }>;
}

export interface RawSummaryDbTransaction {
  id: number;
  date: string;
  schemeId: number | null;
  memberId: number | null;
  folioNo: string | null;
  type: string;
  transactionType?: string | null;
  units: number | null;
  nav: number | null;
  amount: number | null;
  schemeName?: string | null;
  schemeCategory?: string | null;
  memberName?: string | null;
  memberPan?: string | null;
}

export interface RawSummaryDbMember {
  id: number;
  name: string;
  pan: string | null;
  accountStatus?: string | null;
}
