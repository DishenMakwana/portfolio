import { createApiHandler, ApiError } from "@/utils/apiHandler";
import { getIpoDashboardData } from "@/lib/ipoService";
import {
  createIpoRecordAction,
  updateIpoRecordAction,
  deleteIpoRecordAction,
  uploadIpoXlsxAction,
  getIpoTemplateDownloadBufferAction,
} from "@/actions/ipo";
import type {
  IpoDashboardData,
  CreateIpoInput,
  UpdateIpoInput,
} from "@/types/ipo";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<IpoDashboardData>(
  async () => {
    return getIpoDashboardData();
  },
  { cacheControl: "private, s-maxage=120, stale-while-revalidate=300" }
);

export const POST = createApiHandler<unknown>(async (request) => {
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const res = await uploadIpoXlsxAction(formData);
    if (!res.success) {
      throw new ApiError(400, res.message || "Failed to upload IPO file");
    }
    return res;
  }

  if (!contentType.includes("application/json")) {
    throw new ApiError(
      400,
      "Unsupported Content-Type. Expected multipart/form-data or application/json."
    );
  }

  const body = await request.json();
  const action = body.action as string | undefined;

  if (action === "update") {
    const updateData = body.data as UpdateIpoInput;
    const targetId = Number(updateData?.id || body.id);
    if (!targetId) {
      throw new ApiError(400, "Record ID is required for update.");
    }
    const res = await updateIpoRecordAction(targetId, updateData);
    if (!res.success) {
      throw new ApiError(400, res.message || "Failed to update IPO record");
    }
    return res;
  }

  if (action === "delete") {
    const res = await deleteIpoRecordAction(body.id as number);
    if (!res.success) {
      throw new ApiError(400, res.message || "Failed to delete IPO record");
    }
    return res;
  }

  if (action === "template") {
    const res = await getIpoTemplateDownloadBufferAction();
    if (!res.success) {
      throw new ApiError(400, res.error || "Failed to get IPO template");
    }
    return res;
  }

  // Default create
  const createData = (body.data || body) as CreateIpoInput;
  if (!createData || !createData.ipoName || !createData.memberName) {
    throw new ApiError(400, "IPO Name and Member Name are required");
  }

  const result = await createIpoRecordAction(createData);
  if (!result.success) {
    throw new ApiError(400, result.message || "Failed to create IPO record");
  }

  return { id: result.id, message: result.message };
});
