import { createApiHandler } from "@/utils/apiHandler";
import { getBankDepositDashboardData } from "@/lib/bankDepositService";
import { getCurrentFinancialYearAndMonth } from "@/helpers/bankDeposit";
import type { BankDepositDashboardData } from "@/types/bankDeposit";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<BankDepositDashboardData>(
  async (request) => {
    const { searchParams } = new URL(request.url);
    const currentMeta = getCurrentFinancialYearAndMonth();
    const fy = searchParams.get("fy") || currentMeta.financialYear;
    const rawMonth = searchParams.get("month");
    const month =
      rawMonth && !isNaN(parseInt(rawMonth, 10))
        ? parseInt(rawMonth, 10)
        : null;

    return getBankDepositDashboardData(fy, month);
  },
  { cacheControl: "private, s-maxage=120, stale-while-revalidate=300" }
);
