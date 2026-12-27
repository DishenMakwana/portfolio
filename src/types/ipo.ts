import type { SortOrder } from "./tableSort";

export interface IpoSellTradeRow {
  id: number;
  ipoRecordId: number;
  sellPrice: number;
  sellQty: number;
  sellAmount: number;
  tradeDate: string | null;
  notes: string | null;
  createdAt: Date;
}

interface IpoRecordRow {
  id: number;
  broker: string;
  memberName: string;
  memberId: number | null;
  ipoName: string;
  symbol: string | null;
  applicationDate: string | null;
  allotmentDate: string | null;
  listingDate: string | null;
  issuePrice: number;
  allottedQty: number;
  totalInvested: number;
  totalSoldQty: number;
  grossSellAmount: number;
  avgSellPrice: number;
  brokerCharges: number;
  netBankCredit: number;
  netProfit: number;
  returnPct: number;
  status: string;
  notes: string | null;
  sourceFile: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IpoRecordWithTrades extends IpoRecordRow {
  trades: IpoSellTradeRow[];
}

export interface IpoSummaryKpis {
  totalAllotments: number;
  totalInvested: number;
  totalGrossSell: number;
  totalBrokerCharges: number;
  totalNetBankCredit: number;
  totalNetProfit: number;
  overallRoiPct: number;
  taxableCapitalGains: number;
  estimatedStcgTax: number;
  stcgCess: number;
  totalTaxWithCess: number;
  netInHandProfit: number;
  postTaxRoiPct: number;
}

export interface IpoBrokerBreakdown {
  broker: string;
  count: number;
  totalInvested: number;
  totalNetCredit: number;
  netProfit: number;
  returnPct: number;
}

export interface IpoMemberBreakdown {
  memberName: string;
  count: number;
  totalInvested: number;
  totalNetCredit: number;
  netProfit: number;
  returnPct: number;
}

export type IpoSortField =
  "name" | "invested" | "profit" | "returnPct" | "allotmentDate";
export type IpoHoldingStatus = "SOLD" | "HOLDING" | "PARTIAL";

export interface IpoFilterState {
  broker?: string; // 'All' | 'Zerodha' | 'MSFL'
  memberName?: string; // 'All' | 'Dishen' | 'Rupalben'
  search?: string;
  sortBy?: IpoSortField;
  sortOrder?: SortOrder;
}

export interface IpoUrlFilterUpdates {
  broker?: string;
  memberName?: string;
  search?: string;
  sortBy?: IpoFilterState["sortBy"];
  sortOrder?: SortOrder;
  view?: IpoViewMode;
}

export interface IpoDashboardData {
  records: IpoRecordWithTrades[];
  kpis: IpoSummaryKpis;
  brokerBreakdown: IpoBrokerBreakdown[];
  memberBreakdown: IpoMemberBreakdown[];
  brokersList: string[];
  membersList: string[];
}

export interface CreateIpoTradeInput {
  sellPrice: number;
  sellQty: number;
  sellAmount?: number;
  tradeDate?: string;
  notes?: string;
}

export interface CreateIpoInput {
  broker: string;
  memberName: string;
  memberId?: number | null;
  ipoName: string;
  symbol?: string;
  allotmentDate?: string;
  issuePrice: number;
  allottedQty: number;
  brokerCharges?: number;
  netBankCredit?: number;
  notes?: string;
  trades: CreateIpoTradeInput[];
}

export interface UpdateIpoInput extends Partial<CreateIpoInput> {
  id?: number;
}

export interface IpoRollForwardCalculations {
  totalInvested: number;
  totalSoldQty: number;
  grossSellAmount: number;
  avgSellPrice: number;
  brokerCharges: number;
  netBankCredit: number;
  netProfit: number;
  returnPct: number;
  status: IpoHoldingStatus;
}

export interface ExistingIpoComparisonItem {
  id: number;
  broker: string;
  memberName: string;
  memberId: number | null;
  ipoName: string;
  symbol?: string | null;
  allotmentDate: string | null;
  issuePrice: number;
  allottedQty: number;
  totalInvested: number;
  totalSoldQty: number;
  grossSellAmount: number;
  avgSellPrice: number;
  brokerCharges: number;
  netBankCredit: number;
  netProfit: number;
  returnPct: number;
  status: string;
  notes: string | null;
  trades: Array<{
    sellPrice: number;
    sellQty: number;
    sellAmount: number;
    tradeDate: string | null;
    notes: string | null;
  }>;
}

export interface IpoUploadResult {
  success: boolean;
  message: string;
  totalProcessed?: number;
  insertedCount?: number;
  updatedCount?: number;
  skippedCount?: number;
  importedCount?: number;
  errors?: string[];
}

export type IpoViewMode = "bento" | "ledger";

export interface IpoDashboardClientProps {
  initialData: IpoDashboardData;
}

export interface IpoHeroKpiStripProps {
  kpis: IpoSummaryKpis;
}

export interface IpoHeaderBannerProps {
  onOpenUploadModal: () => void;
  onOpenManualModal: () => void;
  onDownloadTemplate: () => void;
  isDownloadingTemplate?: boolean;
}

export interface IpoFilterToolbarProps {
  filter: IpoFilterState;
  onFilterChange: (newFilter: Partial<IpoFilterState>) => void;
  onClearAll: () => void;
  onOpenFilters: () => void;
  activeFilterCount: number;
  viewMode: IpoViewMode;
  onViewModeChange: (mode: IpoViewMode) => void;
}

export interface IpoFilterApplyPayload {
  broker: string;
  memberName: string;
  sortBy: IpoSortField;
  sortOrder: SortOrder;
}

export interface IpoFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  filter: IpoFilterState;
  brokersList: string[];
  membersList: string[];
  totalFilteredCount?: number;
  onApply: (filters: IpoFilterApplyPayload) => void;
}

export interface IpoBentoGridProps {
  records: IpoRecordWithTrades[];
  onEdit: (record: IpoRecordWithTrades) => void;
  onDelete: (id: number) => void;
}

export interface IpoBentoCardProps {
  record: IpoRecordWithTrades;
  onEdit: (record: IpoRecordWithTrades) => void;
  onDelete: (id: number) => void;
}

export interface IpoLedgerTableProps {
  records: IpoRecordWithTrades[];
  filter: IpoFilterState;
  onSortChange: (field: IpoFilterState["sortBy"]) => void;
  onEdit: (record: IpoRecordWithTrades) => void;
  onDelete: (id: number) => void;
}

export interface IpoLedgerTableRowProps {
  record: IpoRecordWithTrades;
  onEdit: (record: IpoRecordWithTrades) => void;
  onDelete: (id: number) => void;
}

export interface IpoUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onDownloadTemplate: () => void;
}

export interface IpoManualEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editRecord?: IpoRecordWithTrades | null;
  brokersList?: string[];
  membersList?: string[];
}
