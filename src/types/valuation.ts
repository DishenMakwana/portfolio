import type { CashFlow } from "./xirr";

export interface ValuationTransactionItem {
  id: number;
  date: string;
  type: string;
  transactionType: string | null;
  units: number;
  purchaseNav: number;
  currentNav: number;
  purchaseAmount: number;
  currentValue: number;
  gain: number;
  holdingDays: number;
  absReturn: number;
  cagr: number;
  xirr: number;
}

export interface ValuationHoldingItem {
  holdingId: number;
  folioNo: string;
  schemeName: string;
  schemeId: number;
  category: string;
  assetClass: string;
  balanceUnits: number;
  purchaseNav: number;
  currentNav: number;
  purchaseValue: number;
  currentValue: number;
  gain: number;
  holdingDays: number;
  absReturn: number;
  cagr: number;
  xirr: number;
  transactions: ValuationTransactionItem[];
}

export interface ValuationCategoryGroup {
  assetClass: string;
  holdings: ValuationHoldingItem[];
  totalPurchaseValue: number;
  totalCurrentValue: number;
  totalGain: number;
  weightedHoldingDays: number;
  absReturnPct: number;
  cagrPct: number;
  xirrPct: number;
}

export interface ValuationMemberGroup {
  memberName: string;
  memberPan: string | null;
  categories: ValuationCategoryGroup[];
  totalPurchaseValue: number;
  totalCurrentValue: number;
  totalGain: number;
  weightedHoldingDays: number;
  absReturnPct: number;
  cagrPct: number;
  xirrPct: number;
}

export interface ValuationRawMemberGroup {
  memberName: string;
  memberPan: string | null;
  categoryMap: Map<string, ValuationHoldingItem[]>;
  categoryCashFlowsMap: Map<string, CashFlow[]>;
  memberCashFlows: CashFlow[];
}

export interface ValuationSummary {
  totalPurchaseValue: number;
  totalCurrentValue: number;
  totalGain: number;
  weightedHoldingDays: number;
  absReturnPct: number;
  cagrPct: number;
  xirrPct: number;
  memberCount: number;
  schemeCount: number;
  folioCount: number;
}

export interface ValuationData {
  members: ValuationMemberGroup[];
  summary: ValuationSummary;
  asOfDate: string;
  reportId: number;
}

export interface ValuationClientProps {
  data: ValuationData;
}

export interface MemberValuationBlockProps {
  member: ValuationMemberGroup;
  expandedFolios: Record<string, boolean>;
  onToggleFolio: (key: string) => void;
}

export interface CategoryValuationBlockProps {
  memberName: string;
  category: ValuationCategoryGroup;
  expandedFolios: Record<string, boolean>;
  onToggleFolio: (key: string) => void;
}

export interface HoldingValuationRowProps {
  folioKey: string;
  holding: ValuationHoldingItem;
  isExpanded: boolean;
  onToggle: () => void;
}

interface ValuationFilteredSummary {
  totalPurchaseValue: number;
  totalCurrentValue: number;
  totalGain: number;
  absReturnPct: number;
  weightedHoldingDays: number;
  cagrPct: number;
  xirrPct: number;
  folioCount: number;
}

export interface ValuationKpiCardsProps {
  summary: ValuationFilteredSummary;
  asOfDate: string;
}

export interface ValuationFiltersProps {
  searchQuery: string;
  selectedMember: string;
  membersList: string[];
  onSearchChange: (query: string) => void;
  onMemberChange: (member: string) => void;
}

export interface ValuationTableProps {
  filteredData: ValuationMemberGroup[];
  summary: ValuationFilteredSummary;
  expandedFolios: Record<string, boolean>;
  hasActiveFilters: boolean;
  onToggleFolio: (key: string) => void;
  onResetFilters: () => void;
}

export interface ValuationSoaDrawerProps {
  holding: ValuationHoldingItem;
  isExpanded: boolean;
}

export interface ValuationPageProps {
  searchParams: Promise<{
    reportId?: string;
  }>;
}

export interface RawDbTransaction {
  id: number;
  date: string;
  schemeId: number | null;
  memberId: number | null;
  folioNo: string | null;
  type: string;
  transactionType: string | null;
  units: number | null;
  nav: number | null;
  amount: number | null;
}

export interface OpenLot {
  id: number;
  date: string;
  type: string;
  transactionType: string | null;
  remainingUnits: number;
  nav: number;
}
