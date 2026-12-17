import { createApiHandler } from "@/utils/apiHandler";
import { getDashboardDataAction } from "@/actions/portfolio";
import type { DashboardData } from "@/types/portfolio";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<DashboardData>(
  async (request) => {
    const { searchParams } = new URL(request.url);
    const reportIdParam = searchParams.get("reportId");
    const reportId = reportIdParam ? parseInt(reportIdParam, 10) : undefined;

    return getDashboardDataAction(reportId);
  },
  { cacheControl: "private, s-maxage=120, stale-while-revalidate=300" }
);
