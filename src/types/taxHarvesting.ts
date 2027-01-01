import type {
  TaxHarvestingLot,
  TaxHarvestingSortField,
  HarvestingSubView,
} from "@/types/transactions";

export type CapitalGainsTaxType = "LTCG" | "STCG";
export type ExtendedTaxType = "LTCG" | "STCG" | "DEBT_SLAB" | "DEBT_LTCG";

export interface MemberTaxMetrics {
  memberCount: number;
  annualLimit: number;
  harvestableLtcg: number;
  totalNetGain: number;
  exemptionUsed: number;
  remainingLimit: number;
  quotaUsedPct: number;
  taxSaved: number;
  totalLoss: number;
  shortTermLoss: number;
  longTermLoss: number;
  lossShield: number;
  lossLotsCount: number;
  underperformingCount: number;
}

export interface TaxHarvestingFilterApplyPayload {
  selectedMember: string;
}

export interface TaxHarvestingFilterModalProps {
  open: boolean;
  onClose: () => void;
  selectedMember: string;
  allMembers: string[];
  onApply: (filters: TaxHarvestingFilterApplyPayload) => void;
}

export interface TaxHarvestingHeroCardsProps {
  memberTaxMetrics: MemberTaxMetrics;
  selectedMember: string;
  elssLockedCount: number;
  elssLockedCurrentValue: number;
  ltcgCurrentValue: number;
  stcgCurrentValue: number;
  ltcgPct: number;
  stcgPct: number;
}

export interface TaxHarvestingPlaybookBannerProps {
  showFaq: boolean;
  onToggleFaq: () => void;
}

export interface TaxHarvestingToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedMember: string;
  onMemberChange: (member: string) => void;
  allMembers: string[];
  onOpenFilterModal: () => void;
}

export interface TaxHarvestingSubViewSwitcherProps {
  subView: HarvestingSubView;
  onSubViewChange: (view: HarvestingSubView) => void;
  gainsCount: number;
  highNavCount: number;
  lossesCount: number;
  underperformingCount: number;
}

export interface TaxHarvestingTableRowProps {
  lot: TaxHarvestingLot;
  subView: HarvestingSubView;
}

export interface TaxHarvestingTableProps {
  subView: HarvestingSubView;
  page: number;
  totalPages: number;
  pageSize: number;
  totalLotsCount: number;
  filteredLotsCount: number;
  paginatedLots: TaxHarvestingLot[];
  onSort: (field: TaxHarvestingSortField) => void;
  renderSortIcon: (field: TaxHarvestingSortField) => React.ReactNode;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}
