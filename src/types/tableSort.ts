import type { ReactNode } from "react";

export type SortOrder = "asc" | "desc";

export interface UseTableSortOptions<TField extends string> {
  defaultField: TField;
  defaultOrder?: SortOrder;
  sortParamKey?: string;
  orderParamKey?: string;
  allowedFields?: readonly TField[];
  onSortChange?: (field: TField, order: SortOrder) => void;
}

export interface UseTableSortReturn<TField extends string> {
  sortField: TField;
  sortOrder: SortOrder;
  setSortField: (field: TField) => void;
  setSortOrder: (order: SortOrder | ((prev: SortOrder) => SortOrder)) => void;
  toggleSort: (field: TField) => void;
  handleSort: (field: TField) => void;
  renderSortIcon: (field: TField, className?: string) => ReactNode;
}
