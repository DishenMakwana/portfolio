import { Suspense } from "react";
import Loading from "@/components/shared/Loading";
import PortfolioSummaryLoader from "@/components/mutual-fund/summary/PortfolioSummaryLoader";
import type { SummaryPageProps } from "@/types/summary";

export const dynamic = "force-dynamic";
export const metadata = { title: "Portfolio Summary — Family Portfolio" };

export default function SummaryPage({ searchParams }: SummaryPageProps) {
  return (
    <Suspense
      fallback={
        <Loading
          title="Loading Portfolio Summary"
          subtitle="Generating portfolio valuation & asset metrics..."
          className="min-h-screen"
        />
      }
    >
      <PortfolioSummaryLoader searchParams={searchParams} />
    </Suspense>
  );
}
