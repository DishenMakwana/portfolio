import { Suspense } from "react";
import Loading from "@/components/shared/Loading";
import AnalysisLinksLoader from "@/components/analysis-links/AnalysisLinksLoader";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Market Analysis Links | Portfolio",
  description:
    "Curated collection of market research tools, stock screeners, and analysis links",
};

export default function AnalysisLinksPage() {
  return (
    <Suspense
      fallback={
        <Loading
          title="Loading Analysis Links"
          subtitle="Fetching curated market tools & screeners..."
        />
      }
    >
      <AnalysisLinksLoader />
    </Suspense>
  );
}
