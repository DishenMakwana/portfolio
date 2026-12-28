import { createApiHandler } from "@/utils/apiHandler";
import {
  getCachedMvMetadata,
  getMvRefreshQueueStatus,
} from "@/lib/mvRefreshManager";
import type { MvRefreshStatusResponse } from "@/types/overview";

export const dynamic = "force-dynamic";

/**
 * Returns live background MV refresh queue state and per-view refresh metadata.
 */
export const GET = createApiHandler<MvRefreshStatusResponse>(
  async () => {
    const queue = getMvRefreshQueueStatus();
    const views = await getCachedMvMetadata();
    return { queue, views };
  },
  { cacheControl: "no-store, max-age=0" }
);
