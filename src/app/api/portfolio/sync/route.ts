import { createApiHandler, ApiError } from "@/utils/apiHandler";
import { globalRefreshAction, syncNavAction } from "@/actions/portfolio";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<{ message?: string }>(async (request) => {
  const body = await request.json().catch(() => ({}));
  const action = body.action as string | undefined;

  if (action === "syncNav") {
    const res = await syncNavAction();
    if (!res.success) {
      throw new ApiError(400, res.error || "Failed to sync NAV & stock values");
    }
    return { message: "NAV & Stock values synced successfully" };
  }

  // Default: global refresh
  const res = await globalRefreshAction();
  if (!res.success) {
    throw new ApiError(400, res.error || "Failed to refresh caches");
  }
  return { message: "All caches cleared & refreshed" };
});
