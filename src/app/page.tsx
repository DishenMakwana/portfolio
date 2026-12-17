import { Suspense } from "react";
import Loading from "@/components/shared/Loading";
import OverviewLoader from "@/components/mutual-fund/overview/OverviewLoader";
import type { PageProps } from "@/types/overview";

export const dynamic = "force-dynamic";

export default function OverviewPage({ searchParams }: PageProps) {
  return (
    <Suspense
      fallback={
        <Loading
          title="Loading Portfolio Overview"
          subtitle="Calculating portfolio XIRR, alpha & asset metrics..."
          className="min-h-screen"
        />
      }
    >
      <OverviewLoader searchParams={searchParams} />
    </Suspense>
  );
}
