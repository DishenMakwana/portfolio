import { apiClient } from "@/service/axiosInstance";
import { notifyMvRefreshStarted } from "@/helpers/mvEvents";
import type { ApiResponse } from "@/types/api";
import type { MvRefreshScope, MvRefreshStatusResponse } from "@/types/overview";
import type {
  QueueMonitorSnapshot,
  TriggerMvRefreshResponse,
} from "@/types/queueMonitor";

/**
 * Fetches lightweight MV refresh queue status for the global banner.
 */
export async function fetchMvRefreshStatusApi(): Promise<
  ApiResponse<MvRefreshStatusResponse>
> {
  return apiClient<MvRefreshStatusResponse>("/api/mv-refresh-status", {
    method: "GET",
  });
}

/**
 * Fetches live in-memory queue state and PostgreSQL mv_refresh_metadata.
 */
export async function fetchQueueMonitorApi(): Promise<
  ApiResponse<QueueMonitorSnapshot>
> {
  return apiClient<QueueMonitorSnapshot>("/api/queue-monitor", {
    method: "GET",
  });
}

/**
 * Enqueues a background Materialized View refresh for the selected scope.
 */
export async function triggerMvQueueRefreshApi(
  scope: MvRefreshScope
): Promise<ApiResponse<TriggerMvRefreshResponse>> {
  const res = await apiClient<TriggerMvRefreshResponse>("/api/queue-monitor", {
    method: "POST",
    body: JSON.stringify({ scope }),
  });
  if (res.success) {
    notifyMvRefreshStarted(scope);
  }
  return res;
}
