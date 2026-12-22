import { createApiHandler, ApiError } from "@/utils/apiHandler";
import {
  getAnalysisLinks,
  calculateAnalysisLinksStats,
} from "@/lib/analysisLinksService";
import {
  createAnalysisLinkAction,
  updateAnalysisLinkAction,
  deleteAnalysisLinkAction,
  togglePinAnalysisLinkAction,
  scrapeLinkPreviewAction,
} from "@/actions/analysisLinks";
import type {
  AnalysisLink,
  CreateAnalysisLinkInput,
  UpdateAnalysisLinkInput,
} from "@/types/analysisLinks";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<{
  links: AnalysisLink[];
  stats: ReturnType<typeof calculateAnalysisLinksStats>;
}>(
  async () => {
    const links = await getAnalysisLinks();
    const stats = calculateAnalysisLinksStats(links);
    return { links, stats };
  },
  { cacheControl: "private, s-maxage=120, stale-while-revalidate=300" }
);

export const POST = createApiHandler<unknown>(async (request) => {
  const body = await request.json();
  const action = body.action as string;

  if (action === "create") {
    return createAnalysisLinkAction(body.data as CreateAnalysisLinkInput);
  }

  if (action === "update") {
    return updateAnalysisLinkAction(body.data as UpdateAnalysisLinkInput);
  }

  if (action === "delete") {
    return deleteAnalysisLinkAction(body.id as number);
  }

  if (action === "togglePin") {
    const currentPinned =
      typeof body.currentPinned === "number"
        ? body.currentPinned
        : body.isPinned
          ? 1
          : 0;
    return togglePinAnalysisLinkAction(Number(body.id), currentPinned);
  }

  if (action === "scrape") {
    return scrapeLinkPreviewAction(body.url as string);
  }

  throw new ApiError(400, "Invalid action");
});
