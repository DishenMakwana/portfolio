import { createApiHandler } from "@/utils/apiHandler";
import { getValuationData } from "@/lib/portfolioService";
import type { ValuationData } from "@/types/valuation";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<ValuationData>(
  async (request) => {
    const { searchParams } = new URL(request.url);
    const reportIdParam = searchParams.get("reportId");
    const reportId = reportIdParam ? parseInt(reportIdParam, 10) : undefined;

    return getValuationData(reportId);
  },
  { cacheControl: "private, s-maxage=120, stale-while-revalidate=300" }
);
