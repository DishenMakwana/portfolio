export interface AnalysisLink {
  id: number;
  url: string;
  title: string;
  description: string | null;
  domain: string;
  faviconUrl: string | null;
  category: string;
  pinned: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface CreateAnalysisLinkInput {
  url: string;
  title?: string;
  description?: string;
  category?: string;
  pinned?: number;
}

export interface UpdateAnalysisLinkInput {
  id: number;
  url?: string;
  title?: string;
  description?: string;
  category?: string;
  pinned?: number;
}

export interface ScrapedLinkMetadata {
  url: string;
  title: string;
  description: string;
  domain: string;
  faviconUrl: string;
}

export interface AnalysisLinksStats {
  totalLinks: number;
  totalCategories: number;
  topDomains: { domain: string; count: number }[];
  pinnedCount: number;
}

export interface AnalysisLinksClientProps {
  initialLinks: AnalysisLink[];
  stats: AnalysisLinksStats;
}

export interface AnalysisLinksHeaderProps {
  linksCount: number;
  categoriesCount: number;
  pinnedCount: number;
}

export interface AnalysisLinksAddFormCardProps {
  urlInput: string;
  onUrlInputChange: (value: string) => void;
  onUrlBlur: () => Promise<void>;
  customTitle: string;
  onCustomTitleChange: (value: string) => void;
  customCategory: string;
  onCustomCategoryChange: (value: string) => void;
  customDescription: string;
  onCustomDescriptionChange: (value: string) => void;
  showAdvancedInputs: boolean;
  onToggleAdvancedInputs: () => void;
  isScrapingPreview: boolean;
  isPending: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export type AnalysisLinksViewMode = "table" | "bento";
export type AnalysisLinksSortOrder = "newest" | "oldest" | "title";

export interface AnalysisLinksToolbarProps {
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  selectedCategoryFilter: string;
  onCategoryFilterChange: (category: string) => void;
  allCategories: string[];
  sortOrder: AnalysisLinksSortOrder;
  onSortOrderChange: (order: AnalysisLinksSortOrder) => void;
  viewMode: AnalysisLinksViewMode;
  onViewModeChange: (mode: AnalysisLinksViewMode) => void;
}

export interface AnalysisLinksTableRowProps {
  link: AnalysisLink;
  index: number;
  onTogglePin: (link: AnalysisLink) => void;
  onCopyUrl: (id: number, url: string) => void;
  isCopied: boolean;
  onEdit: (link: AnalysisLink) => void;
  onDelete: (id: number) => void;
}

export interface AnalysisLinksTableViewProps {
  filteredLinks: AnalysisLink[];
  paginatedLinks: AnalysisLink[];
  page: number;
  totalPages: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  searchQuery: string;
  selectedCategoryFilter: string;
  onResetFilters: () => void;
  onTogglePin: (link: AnalysisLink) => void;
  onCopyUrl: (id: number, url: string) => void;
  copiedId: number | null;
  onEdit: (link: AnalysisLink) => void;
  onDelete: (id: number) => void;
}

export interface AnalysisLinksBentoCardProps {
  link: AnalysisLink;
  index: number;
  onTogglePin: (link: AnalysisLink) => void;
  onCopyUrl: (id: number, url: string) => void;
  isCopied: boolean;
  onEdit: (link: AnalysisLink) => void;
  onDelete: (id: number) => void;
}

export interface AnalysisLinksBentoGridProps {
  filteredLinks: AnalysisLink[];
  paginatedLinks: AnalysisLink[];
  page: number;
  totalPages: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  searchQuery: string;
  selectedCategoryFilter: string;
  onResetFilters: () => void;
  onTogglePin: (link: AnalysisLink) => void;
  onCopyUrl: (id: number, url: string) => void;
  copiedId: number | null;
  onEdit: (link: AnalysisLink) => void;
  onDelete: (id: number) => void;
}

export interface AnalysisLinksEditModalProps {
  isOpen: boolean;
  link: AnalysisLink | null;
  onClose: () => void;
  onUpdateLink: (e: React.FormEvent) => void;
  onLinkChange: (updated: AnalysisLink) => void;
  isPending: boolean;
}
