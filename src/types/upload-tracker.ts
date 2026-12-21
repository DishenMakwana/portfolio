export interface ReportRef {
  id: number;
  asOfDate: string;
}

export interface DeleteReportButtonProps {
  reportId: number;
  dateLabel: string;
  redirectTo?: string;
  variant?: "default" | "icon";
}

export interface UploadTrackerControlsProps {
  reportsList: ReportRef[];
  selectedReport: ReportRef | null;
}

export interface ReportRow {
  id: number;
  asOfDate: string;
  uploadedAt: string;
  filename: string;
  cagr: number | null;
}

export interface UploadedFilesListProps {
  reportsList: ReportRow[];
}

export interface UploadTrackerPageProps {
  searchParams: Promise<{ reportId?: string; month?: string }>;
}

export interface UploadTrackerClientProps {
  reportsList: ReportRow[];
  selectedReport: ReportRef | null;
  unmappedCount: number;
  firstCasReportDate?: string;
}

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface UploadTrackerHeaderProps {
  reportsList: ReportRow[];
  selectedReport: ReportRef | null;
}

export interface UploadTrackerMetricCardsProps {
  totalSnapshots: number;
  uploadedDaysCount: number;
  missedDaysCount: number;
  latestReport: ReportRow | null;
}

export interface UploadTrackerCalendarNavProps {
  activeMonth: Date;
  prevMonth: Date | null;
  nextMonth: Date | null;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

export interface UploadTrackerCalendarGridProps {
  activeMonth: Date;
  reportByDate: Map<string, ReportRow>;
  firstReportDate: Date;
  lastExpectedSnapshotDate: Date;
}

export interface UploadTrackerCalendarCardProps {
  reportsCount: number;
  activeMonth: Date;
  prevMonth: Date | null;
  nextMonth: Date | null;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  reportByDate: Map<string, ReportRow>;
  firstReportDate: Date;
  lastExpectedSnapshotDate: Date;
}

export interface UploadHoldingsDropzoneCardProps {
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
}

export interface UploadedXlsxFilesCardProps {
  reportsList: ReportRow[];
}

export interface UploadTrackerMissedDatesCardProps {
  missedDays: Date[];
}
