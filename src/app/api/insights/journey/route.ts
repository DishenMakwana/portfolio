import { createApiHandler, ApiError } from "@/utils/apiHandler";
import { getInvestmentJourneyDataAction } from "@/actions/journey";
import type {
  InvestmentJourneyData,
  JourneyTimeframeFilter,
} from "@/types/journey";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<InvestmentJourneyData>(
  async (request) => {
    const { searchParams } = new URL(request.url);
    const filter =
      (searchParams.get("filter") as JourneyTimeframeFilter) || "current_fy";
    const start = searchParams.get("start") || undefined;
    const end = searchParams.get("end") || undefined;

    const customRange = start || end ? { start, end } : undefined;
    const res = await getInvestmentJourneyDataAction(filter, customRange);

    if (!res.success || !res.data) {
      throw new ApiError(
        400,
        res.error || "Failed to fetch investment journey data"
      );
    }

    return res.data;
  },
  { cacheControl: "private, s-maxage=120, stale-while-revalidate=300" }
);

export const POST = createApiHandler<InvestmentJourneyData>(async (request) => {
  const body = await request.json();
  const filter = (body.filter as JourneyTimeframeFilter) || "current_fy";
  const customRange = body.customRange as
    { start?: string; end?: string } | undefined;

  const res = await getInvestmentJourneyDataAction(filter, customRange);

  if (!res.success || !res.data) {
    throw new ApiError(
      400,
      res.error || "Failed to fetch investment journey data"
    );
  }

  return res.data;
});
