import { apiClient } from "@/service/axiosInstance";
import type { ApiResponse } from "@/types/api";
import type { BullionRatesResponse } from "@/types/portfolio";

/**
 * Refresh bullion live data
 */
export async function refreshBullionApi(): Promise<
  ApiResponse<BullionRatesResponse>
> {
  return apiClient<BullionRatesResponse>("/api/bullion", {
    params: { refresh: "true" },
  });
}
