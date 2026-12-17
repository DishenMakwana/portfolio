import { createApiHandler } from "@/utils/apiHandler";
import { getPortfolioSummaryData } from "@/lib/portfolioSummaryService";
import type { PortfolioSummaryData } from "@/types/summary";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<PortfolioSummaryData>(
  async (request) => {
    const { searchParams } = new URL(request.url);
    const reportIdParam = searchParams.get("reportId");
    const reportId = reportIdParam ? parseInt(reportIdParam, 10) : undefined;

    return getPortfolioSummaryData(reportId);
  },
  { cacheControl: "private, s-maxage=120, stale-while-revalidate=300" }
);
