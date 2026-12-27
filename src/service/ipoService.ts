import { apiClient } from "@/service/axiosInstance";
import type { ApiResponse } from "@/types/api";
import type {
  CreateIpoInput,
  UpdateIpoInput,
  IpoUploadResult,
} from "@/types/ipo";

/**
 * Create manual IPO record or trade
 */
export async function createIpoTradeApi(
  data: CreateIpoInput
): Promise<ApiResponse<{ id?: number; message: string }>> {
  return apiClient<{ id?: number; message: string }>("/api/ipos", {
    method: "POST",
    body: JSON.stringify({ action: "create", data }),
  });
}

/**
 * Update existing IPO record or trades
 */
export async function updateIpoRecordApi(
  data: UpdateIpoInput
): Promise<ApiResponse<{ success: boolean; message: string }>> {
  return apiClient<{ success: boolean; message: string }>("/api/ipos", {
    method: "POST",
    body: JSON.stringify({ action: "update", data }),
  });
}

/**
 * Delete IPO record
 */
export async function deleteIpoRecordApi(
  id: number
): Promise<ApiResponse<{ success: boolean; message: string }>> {
  return apiClient<{ success: boolean; message: string }>("/api/ipos", {
    method: "POST",
    body: JSON.stringify({ action: "delete", id }),
  });
}

/**
 * Get IPO template download buffer
 */
export async function getIpoTemplateDownloadApi(): Promise<
  ApiResponse<{ base64?: string; filename?: string; mimeType?: string }>
> {
  return apiClient<{ base64?: string; filename?: string; mimeType?: string }>(
    "/api/ipos",
    {
      method: "POST",
      body: JSON.stringify({ action: "template" }),
    }
  );
}

/**
 * Upload IPO workbook (.xlsx)
 */
export async function uploadIpoXlsxApi(
  formData: FormData
): Promise<ApiResponse<IpoUploadResult>> {
  return apiClient<IpoUploadResult>("/api/ipos", {
    method: "POST",
    body: formData,
  });
}
