import { apiClient } from "@/service/axiosInstance";
import { notifyMvRefreshStarted } from "@/helpers/mvEvents";
import type { ApiResponse } from "@/types/api";
import type { TransactionUploadResult } from "@/types/transactionUpload";

/**
 * Refresh all portfolio server caches
 */
export async function globalRefreshApi(): Promise<
  ApiResponse<{ message?: string }>
> {
  return apiClient<{ message?: string }>("/api/portfolio/sync", {
    method: "POST",
    body: JSON.stringify({ action: "globalRefresh" }),
  });
}

/**
 * Trigger sync of latest mutual fund NAVs and stock values
 */
export async function syncNavApi(): Promise<ApiResponse<{ message?: string }>> {
  return apiClient<{ message?: string }>("/api/portfolio/sync", {
    method: "POST",
    body: JSON.stringify({ action: "syncNav" }),
  });
}

/**
 * Upload portfolio valuation report spreadsheet
 */
export async function uploadReportApi(
  formData: FormData
): Promise<ApiResponse<{ reportId?: number }>> {
  const res = await apiClient<{ reportId?: number }>("/api/uploads", {
    method: "POST",
    body: formData,
  });
  if (res.success) notifyMvRefreshStarted("mf_holdings_upload");
  return res;
}

/**
 * Delete a portfolio valuation report snapshot
 */
export async function deleteReportApi(
  reportId: number
): Promise<ApiResponse<unknown>> {
  const res = await apiClient<unknown>("/api/uploads", {
    method: "POST",
    body: JSON.stringify({ action: "deleteReport", reportId }),
  });
  if (res.success) notifyMvRefreshStarted("mf_holdings_upload");
  return res;
}

/**
 * Upload mutual fund CAS transactions excel
 */
export async function uploadTransactionsApi(
  formData: FormData
): Promise<ApiResponse<TransactionUploadResult>> {
  if (!formData.has("action")) {
    formData.append("action", "transactions");
  }
  const res = await apiClient<TransactionUploadResult>("/api/uploads", {
    method: "POST",
    body: formData,
  });
  if (res.success) notifyMvRefreshStarted("mf_tx_upload");
  return res;
}

/**
 * Upload SIP mandates spreadsheet
 */
export async function uploadSipApi(
  formData: FormData
): Promise<
  ApiResponse<{ inserted?: number; skipped?: number; total?: number }>
> {
  if (!formData.has("action")) {
    formData.append("action", "sip");
  }
  const res = await apiClient<{
    inserted?: number;
    skipped?: number;
    total?: number;
  }>("/api/uploads", {
    method: "POST",
    body: formData,
  });
  if (res.success) notifyMvRefreshStarted("mf_holdings_upload");
  return res;
}

/**
 * Clear all SIP mandates
 */
export async function clearSipMandatesApi(): Promise<ApiResponse<unknown>> {
  const res = await apiClient<unknown>("/api/uploads", {
    method: "POST",
    body: JSON.stringify({ action: "clearSips" }),
  });
  if (res.success) notifyMvRefreshStarted("mf_holdings_upload");
  return res;
}
