import { apiClient } from "@/service/axiosInstance";
import type { ApiResponse } from "@/types/api";
import type {
  AnalysisLink,
  CreateAnalysisLinkInput,
  UpdateAnalysisLinkInput,
} from "@/types/analysisLinks";

/**
 * Create a new analysis link
 */
export async function createAnalysisLinkApi(
  data: CreateAnalysisLinkInput
): Promise<ApiResponse<AnalysisLink>> {
  return apiClient<AnalysisLink>("/api/analysis-links", {
    method: "POST",
    body: JSON.stringify({ action: "create", data }),
  });
}

/**
 * Update an existing analysis link
 */
export async function updateAnalysisLinkApi(
  data: UpdateAnalysisLinkInput
): Promise<ApiResponse<AnalysisLink>> {
  return apiClient<AnalysisLink>("/api/analysis-links", {
    method: "POST",
    body: JSON.stringify({ action: "update", data }),
  });
}

/**
 * Delete an analysis link
 */
export async function deleteAnalysisLinkApi(
  id: number
): Promise<ApiResponse<{ id: number }>> {
  return apiClient<{ id: number }>("/api/analysis-links", {
    method: "POST",
    body: JSON.stringify({ action: "delete", id }),
  });
}

/**
 * Toggle pin status of an analysis link
 */
export async function togglePinAnalysisLinkApi(
  id: number,
  isPinned: boolean
): Promise<ApiResponse<AnalysisLink>> {
  return apiClient<AnalysisLink>("/api/analysis-links", {
    method: "POST",
    body: JSON.stringify({ action: "togglePin", id, isPinned }),
  });
}

/**
 * Scrape metadata preview for an analysis link
 */
export async function scrapeLinkPreviewApi(
  url: string
): Promise<
  ApiResponse<{ title: string; description: string; favicon: string }>
> {
  return apiClient<{ title: string; description: string; favicon: string }>(
    "/api/analysis-links",
    {
      method: "POST",
      body: JSON.stringify({ action: "scrape", url }),
    }
  );
}
