import type { SortOrder } from "./tableSort";

export interface FilterOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export interface SingleSelectFilterProps<T extends string = string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: (T | FilterOption<T>)[];
  allLabel?: string;
  allId?: T;
  showAllOption?: boolean;
}

export interface MultiSelectFilterProps<T extends string = string> {
  label: string;
  values: T[];
  onChange: (values: T[]) => void;
  options: (T | FilterOption<T>)[];
  allLabel?: string;
  onClear?: () => void;
}

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  resultCount?: number;
  totalCount?: number;
  resultLabel?: string;
  className?: string;
}

export interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "warning" | "info";
  isPending?: boolean;
  warningNote?: string;
  children?: React.ReactNode;
}

export interface MemberOption {
  name: string;
  count?: number;
}

export interface MemberFilterPillsProps {
  members: (string | MemberOption)[];
  selectedMember: string;
  onSelect: (member: string) => void;
  className?: string;
}

export interface TablePaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (size: number) => void;
  totalItems?: number;
  showingStart?: number;
  showingEnd?: number;
  itemName?: string;
  maxVisiblePages?: number;
  className?: string;
}

export interface TableSortIconProps {
  isActive: boolean;
  sortOrder?: SortOrder;
  className?: string;
}

export interface WeightedSearchField {
  text: string | null | undefined;
  weight: number;
}

export interface SearchScoreResult {
  matchedTermsCount: number;
  totalScore: number;
}

export type SearchScoreMap<K = number> = Map<K, SearchScoreResult>;
export type SearchScoreStringMap = Map<string, SearchScoreResult>;

interface CustomDropdownOption<T extends string | number = string | number> {
  value: T;
  label: string;
  subLabel?: string;
  icon?: React.ReactNode;
}

export interface CustomDropdownProps<
  T extends string | number = string | number,
> {
  value: T;
  onChange: (value: T) => void;
  options: CustomDropdownOption<T>[];
  placeholder?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  dropdownClassName?: string;
  align?: "left" | "right";
}
