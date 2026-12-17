import type { ReactNode } from "react";
import type { SchemeRankingsMap } from "./fund-details";

export const HOLDINGS_SORT_FIELDS = [
  "currentValue",
  "purchaseValue",
  "gain",
  "absoluteReturn",
  "xirr",
  "alpha",
  "cagr",
  "holdingDays",
  "athCorrectionPct",
] as const;

export type HoldingsSortField = (typeof HOLDINGS_SORT_FIELDS)[number];
export type HoldingsCategoryFilters = string[];
export type HoldingStatusFilter = "all" | "active" | "inactive";

interface Holding {
  id: number;
  schemeId: number;
  memberId: number;
  schemeName: string;
  category: string;
  schemeCodeApi?: string | null;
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
  xirr: number;
  alpha: number;
  benchmarkXirr?: number | null;
  benchmarkCagr?: number | null;
  athNav?: number | null;
  athDate?: string | null;
  athCorrectionPct?: number | null;
  athDaysDiff?: number | null;
  isLumpsumOpportunity?: boolean;
}

interface HoldingsMemberSummary {
  name: string;
}

export interface HoldingsTabProps {
  holdings: Holding[];
  memberSummaries: HoldingsMemberSummary[];
  initialMember?: string;
  categoryRankingsMap?: SchemeRankingsMap;
}

export interface PageProps {
  searchParams: Promise<{ reportId?: string; member?: string }>;
}

export interface FolioBadgeProps {
  folioNo?: string | null;
  className?: string;
  showPrefix?: boolean;
}

export interface HoldingsFilterApplyPayload {
  member: string;
  plan: string;
  status: HoldingStatusFilter;
  categories: HoldingsCategoryFilters;
}

export interface HoldingsFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  memberFilter: string;
  memberOptions: { id: string; label: string }[];
  planFilter: string;
  statusFilter: HoldingStatusFilter;
  categoryFilters: HoldingsCategoryFilters;
  categoryOptions: string[];
  onApply: (filters: HoldingsFilterApplyPayload) => void;
}

export interface HoldingsToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  onOpenFilters: () => void;
  memberFilter: string;
  onMemberChange: (member: string) => void;
  planFilter: string;
  onPlanChange: (plan: string) => void;
  statusFilter: HoldingStatusFilter;
  onStatusChange: (status: HoldingStatusFilter) => void;
  categoryFilters: HoldingsCategoryFilters;
  onCategoryToggle: (category: string) => void;
  onClearAll: () => void;
}

export interface HoldingsTableTopBarProps {
  page: number;
  totalPages: number;
  showingCount: number;
  activeTotalCount: number;
  totalHoldingsCount: number;
  statusFilter: string;
}

export interface HoldingsTableRowProps {
  holding: Holding;
  rank: number | string;
  categoryRankingsMap?: SchemeRankingsMap;
  onRowClick: () => void;
}

export interface HoldingsTableEmptyStateProps {
  onResetFilters: () => void;
}

export interface HoldingsTableProps {
  holdings: Holding[];
  rankMap: Map<number, number>;
  categoryRankingsMap?: SchemeRankingsMap;
  sortField: HoldingsSortField;
  renderSortIcon: (field: HoldingsSortField) => ReactNode;
  onSort: (field: HoldingsSortField) => void;
  page: number;
  pageSize: number;
  totalPages: number;
  totalFilteredCount: number;
  activeTotalCount: number;
  totalHoldingsCount: number;
  statusFilter: string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onResetFilters: () => void;
}
