export type DepositStatus =
  "AVAILABLE" | "NEAR_LIMIT" | "REACHED" | "EXCEEDED" | "NOT_CONFIGURED";

export interface DepositTransactionWithRelations {
  id: number;
  personBankAccountId: number;
  depositDate: string;
  financialYear: string;
  month: number;
  amount: number;
  comment: string | null;
  personId: number;
  personName: string;
  bankId: number;
  bankName: string;
  accountIdentifier: string;
  accountNumber: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AccountMonthlySummary {
  accountId: number;
  personId: number;
  bankId: number;
  bankName: string;
  accountIdentifier: string;
  accountNumber: string | null;
  monthlyLimit: number;
  depositedAmount: number;
  remainingLimit: number;
  utilizationPct: number;
  status: DepositStatus;
  depositCount: number;
}

export interface PersonMonthlySummary {
  personId: number;
  personName: string;
  notes: string | null;
  annualTargetLimit: number;
  annualTotalDeposited: number;
  annualRemainingLimit: number;
  annualUtilizationPct: number;
  annualStatus: DepositStatus;
  totalMonthlyLimit: number;
  totalMonthDeposited: number;
  totalMonthRemaining: number;
  monthUtilizationPct: number;
  overallStatus: DepositStatus;
  accounts: AccountMonthlySummary[];
}

export interface BankDepositKpis {
  totalFyDeposited: number;
  totalFyAnnualTarget: number;
  fyRemainingLimit: number;
  monthDeposited: number;
  monthTotalLimit: number;
  monthRemainingLimit: number;
  totalPersonsCount: number;
  totalAccountsCount: number;
  totalTransactionsCount: number;
}

export interface BankDepositDashboardData {
  financialYear: string;
  month: number | null;
  availableFinancialYears: string[];
  kpis: BankDepositKpis;
  persons: PersonMonthlySummary[];
  transactions: DepositTransactionWithRelations[];
  allPersonsList: { id: number; name: string }[];
  allBanksList: { id: number; bankName: string }[];
  allAccountsList: {
    id: number;
    personId: number;
    bankId: number;
    bankName: string;
    accountIdentifier: string;
  }[];
}

export interface CreateDepositInput {
  personBankAccountId: number;
  depositDate: string; // YYYY-MM-DD
  amount: number;
  comment?: string | null;
}

export interface UpdateDepositInput {
  id: number;
  personBankAccountId: number;
  depositDate: string; // YYYY-MM-DD
  amount: number;
  comment?: string | null;
}

export interface UpsertMonthlyLimitInput {
  personBankAccountId: number;
  financialYear: string;
  month: number;
  monthlyLimit: number;
}

export interface UpsertAnnualLimitInput {
  personId: number;
  financialYear: string;
  annualTargetLimit: number;
}

export interface CloneLimitsInput {
  sourceFY: string;
  targetFY: string;
}

export type DepositViewMode = "cards" | "ledger";

export interface MonthMeta {
  month: number;
  label: string;
  shortLabel: string;
  year: number;
}

export interface BankDepositFilter {
  search?: string;
  personId?: number;
  bankId?: number;
  status?: string;
}

export interface BankDepositUrlFilterUpdates {
  fy?: string;
  month?: number | null;
  search?: string;
  personId?: number;
  bankId?: number;
  status?: string;
  view?: DepositViewMode;
}

export interface BankDepositHeaderBannerProps {
  onOpenAddDeposit: () => void;
  onDownloadExcel: () => void;
  isExporting: boolean;
}

export interface BankDepositFilterApplyPayload {
  personId: number;
  bankId: number;
  status: string;
  selectedMonth: number | null;
}

export interface BankDepositFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  filter: BankDepositFilter;
  allPersonsList: { id: number; name: string }[];
  allBanksList: { id: number; bankName: string }[];
  selectedMonth: number | null;
  monthsMeta: MonthMeta[];
  totalFilteredCount?: number;
  onApply: (filters: BankDepositFilterApplyPayload) => void;
}

export interface BankDepositToolbarProps {
  filter: BankDepositFilter;
  onFilterChange: (patch: Partial<BankDepositFilter>) => void;
  onClearFilters: () => void;
  activeFilterCount: number;
  allPersonsList: { id: number; name: string }[];
  allBanksList: { id: number; bankName: string }[];
  viewMode: DepositViewMode;
  onViewModeChange: (mode: DepositViewMode) => void;
  onOpenFilterModal: () => void;
}

export interface PersonBankOverviewSectionProps {
  persons: PersonMonthlySummary[];
  financialYear: string;
  onFinancialYearChange: (fy: string) => void;
  availableFinancialYears: string[];
  monthLabel: string;
  viewMode: DepositViewMode;
  onDepositToAccount: (accountId: number, personId: number) => void;
  onEditAnnualTarget?: (person: {
    personId: number;
    personName: string;
    annualTargetLimit: number;
  }) => void;
  onOpenManageLimits?: () => void;
  onOpenCloneLimits?: () => void;
}

export interface PersonBentoCardProps {
  person: PersonMonthlySummary;
  onDepositToAccount: (accountId: number, personId: number) => void;
  onEditAnnualTarget?: (person: {
    personId: number;
    personName: string;
    annualTargetLimit: number;
  }) => void;
  isAllMonths?: boolean;
}

export interface PersonLedgerTableRowProps {
  person: PersonMonthlySummary;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onDepositToAccount: (accountId: number, personId: number) => void;
  onEditAnnualTarget?: (person: {
    personId: number;
    personName: string;
    annualTargetLimit: number;
  }) => void;
  isAllMonths?: boolean;
}

export interface PersonLedgerTableProps {
  persons: PersonMonthlySummary[];
  financialYear: string;
  onFinancialYearChange: (fy: string) => void;
  availableFinancialYears: string[];
  monthLabel: string;
  onDepositToAccount: (accountId: number, personId: number) => void;
  onEditAnnualTarget?: (person: {
    personId: number;
    personName: string;
    annualTargetLimit: number;
  }) => void;
  onOpenManageLimits?: () => void;
  onOpenCloneLimits?: () => void;
  isAllMonths?: boolean;
}

export interface PersonInspectPanelProps {
  person: PersonMonthlySummary;
  onClose: () => void;
  onDepositToAccount: (accountId: number, personId: number) => void;
  isAllMonths?: boolean;
}

export interface BankDepositLedgerTableProps {
  transactions: DepositTransactionWithRelations[];
  onEdit: (tx: DepositTransactionWithRelations) => void;
  onDelete: (tx: DepositTransactionWithRelations) => void;
  onOpenAddDeposit?: () => void;
}

export interface BankDepositDashboardClientProps {
  initialData: BankDepositDashboardData;
}

export interface BankDepositHeroKpiStripProps {
  kpis: BankDepositKpis;
  financialYear: string;
  monthLabel: string;
}

export type DepositLedgerSortField = "date" | "amount" | "person" | "bank";

export interface AddEditDepositModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    data: CreateDepositInput | UpdateDepositInput
  ) => Promise<{ success: boolean; message: string }>;
  transaction: DepositTransactionWithRelations | null;
  allPersonsList: { id: number; name: string }[];
  allAccountsList: {
    id: number;
    personId: number;
    bankId: number;
    bankName: string;
    accountIdentifier: string;
  }[];
  defaultDate?: string;
}

export interface CloneLimitsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClone: (
    data: CloneLimitsInput
  ) => Promise<{ success: boolean; message: string }>;
  currentFY: string;
}

export interface DeleteConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  transaction: DepositTransactionWithRelations | null;
  isDeleting: boolean;
}

export interface BankDepositsPageProps {
  searchParams?: Promise<{ fy?: string; month?: string }>;
}

export interface EditingPersonTargetState {
  personId: number;
  personName: string;
  annualTargetLimit: number;
}

export interface EditPersonAnnualTargetModalProps {
  isOpen: boolean;
  onClose: () => void;
  person: EditingPersonTargetState | null;
  financialYear: string;
  onSuccess: () => void;
}

export interface ManageMonthlyLimitsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveMonthlyLimit: (
    data: UpsertMonthlyLimitInput
  ) => Promise<{ success: boolean; message: string }>;
  onSaveAnnualLimit: (
    data: UpsertAnnualLimitInput
  ) => Promise<{ success: boolean; message: string }>;
  financialYear: string;
  allPersonsList: { id: number; name: string }[];
  allAccountsList: {
    id: number;
    personId: number;
    bankId: number;
    bankName: string;
    accountIdentifier: string;
  }[];
}
