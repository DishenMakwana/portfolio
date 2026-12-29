import type {
  MvRefreshMetadataRow,
  MvRefreshQueueStatus,
  MvRefreshScope,
} from "@/types/overview";

export type QueueType = "mv" | "nav";

export type QueueJobStatus = "running" | "success" | "error";

export interface InsertQueueExecutionLogParams {
  queueType: QueueType;
  jobName: string;
  triggerSource: string;
  enqueuedAt: string;
  startedAt: string;
}

export interface CompleteQueueExecutionLogParams {
  status: "success" | "error";
  finishedAt: string;
  durationMs: number;
  error: string | null;
}

export interface QueueJobHistoryEntry {
  id: string;
  name: string;
  triggerSource: string;
  status: QueueJobStatus;
  enqueuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  error: string | null;
}

export interface NavQueueStatusSnapshot {
  isIdle: boolean;
  activeKey: string | null;
  pendingCount: number;
  queuedKeys: string[];
  recentTasks: QueueJobHistoryEntry[];
}

export interface QueueMonitorSnapshot {
  serverTime: string;
  mvQueue: MvRefreshQueueStatus;
  mvRecentJobs: QueueJobHistoryEntry[];
  combinedRecentJobs: QueueJobHistoryEntry[];
  navQueue: NavQueueStatusSnapshot;
  mvMetadata: MvRefreshMetadataRow[];
  scopeOptions: ScopeOptionItem[];
}

export interface QueueMonitorClientProps {
  initialData: QueueMonitorSnapshot;
}

export interface TriggerMvRefreshResponse {
  enqueued: boolean;
  scope: MvRefreshScope;
  mvQueue: MvRefreshQueueStatus;
}

export type MvTelemetryFilter = "all" | "slow" | "errors";

export type MvTelemetrySortField =
  | "viewName"
  | "triggerSource"
  | "rowCount"
  | "lastDurationMs"
  | "lastRefreshedAt"
  | "status";

export interface ScopeOptionItem {
  scope: MvRefreshScope;
  label: string;
  viewCount: number;
  views: string[];
}

export type QueueStreamTab = "mv" | "nav" | "history";

export interface QueueMvHealthStats {
  total: number;
  healthy: number;
  slowCount: number;
  errorCount: number;
  maxDur: number;
  totalRows: number;
}

export interface QueueStatusBadgeProps {
  status: string;
}

export interface QueueControlsBarProps {
  serverTime: string;
  nowMs: number;
  autoPoll: boolean;
  isFetching: boolean;
  onToggleAutoPoll: () => void;
  onRefresh: () => void;
}

export interface QueueSummaryKpiCardsProps {
  mvQueue: MvRefreshQueueStatus;
  navQueue: NavQueueStatusSnapshot;
  mvHealthStats: QueueMvHealthStats;
  combinedRecentJobsCount: number;
  nowMs: number;
}

export interface QueueStateSectionProps {
  mvQueue: MvRefreshQueueStatus;
  navQueue: NavQueueStatusSnapshot;
  nowMs: number;
}

export interface QueueTriggerRefreshSectionProps {
  scopeOptions: ScopeOptionItem[];
  triggeringScope: MvRefreshScope | null;
  onTriggerScope: (scope: MvRefreshScope) => void;
}

export interface QueueExecutionStreamProps {
  mvQueue: MvRefreshQueueStatus;
  navQueue: NavQueueStatusSnapshot;
  mvRecentJobs: QueueJobHistoryEntry[];
  combinedRecentJobs: QueueJobHistoryEntry[];
}

export interface QueueMvTelemetryTableProps {
  mvMetadata: MvRefreshMetadataRow[];
  mvHealthStats: QueueMvHealthStats;
  nowMs: number;
}
