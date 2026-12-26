import { createApiHandler, ApiError } from "@/utils/apiHandler";
import { getBullionData } from "@/lib/bullionService";
import type { BullionRatesResponse } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<BullionRatesResponse>(
  async (request) => {
    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get("refresh") === "true";
    const days = searchParams.get("days") || 365;

    const res = await getBullionData(forceRefresh, days);
    if (!res.success || !res.data) {
      throw new ApiError(500, res.error || "Failed to fetch bullion rates");
    }

    return res.data;
  },
  { cacheControl: "private, s-maxage=120, stale-while-revalidate=300" }
);
