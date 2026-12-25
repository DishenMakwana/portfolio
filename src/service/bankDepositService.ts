import { apiClient } from "@/service/axiosInstance";
import type { BankDepositDashboardData } from "@/types/bankDeposit";

export async function fetchBankDepositDashboardData(
  fy: string,
  month?: number | null,
  options?: { skipCache?: boolean }
): Promise<BankDepositDashboardData> {
  const query =
    month && month > 0
      ? `/api/bank-deposits?fy=${encodeURIComponent(fy)}&month=${month}`
      : `/api/bank-deposits?fy=${encodeURIComponent(fy)}`;
  const res = await apiClient<BankDepositDashboardData>(query, {
    skipCache: options?.skipCache ?? true,
    headers: {
      "Cache-Control": "no-cache",
    },
  });
  if (!res.success || !res.data) {
    throw new Error(res.error || "Failed to fetch bank deposit data.");
  }
  return res.data;
}

export function getExcelExportUrl(fy: string, month?: number | null): string {
  return month && month > 0
    ? `/api/bank-deposits/export?fy=${encodeURIComponent(fy)}&month=${month}`
    : `/api/bank-deposits/export?fy=${encodeURIComponent(fy)}`;
}
