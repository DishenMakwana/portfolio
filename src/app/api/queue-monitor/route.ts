import { createApiHandler, ApiError } from "@/utils/apiHandler";
import {
  enqueueMvRefresh,
  getMvRefreshQueueStatus,
  getQueueMonitorSnapshot,
} from "@/lib/mvRefreshManager";
import type { MvRefreshScope } from "@/types/overview";
import type {
  QueueMonitorSnapshot,
  TriggerMvRefreshResponse,
} from "@/types/queueMonitor";

export const dynamic = "force-dynamic";

const VALID_SCOPES = new Set<MvRefreshScope>([
  "mf_holdings_upload",
  "mf_tx_upload",
  "zerodha_holdings_upload",
  "zerodha_tx_upload",
  "msfl_holdings_upload",
  "nav_sync",
  "full",
]);

export const GET = createApiHandler<QueueMonitorSnapshot>(
  async () => getQueueMonitorSnapshot(),
  { cacheControl: "no-store, max-age=0" }
);

export const POST = createApiHandler<TriggerMvRefreshResponse>(
  async (request) => {
    const body = (await request.json()) as { scope?: string };
    const scope = body.scope as MvRefreshScope | undefined;
    if (!scope || !VALID_SCOPES.has(scope)) {
      throw new ApiError(400, "Invalid MV refresh scope");
    }

    const enqueued = enqueueMvRefresh(scope, "manual_queue_monitor");
    return {
      enqueued,
      scope,
      mvQueue: getMvRefreshQueueStatus(),
    };
  },
  { cacheControl: "no-store, max-age=0" }
);
