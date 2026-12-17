import { Suspense } from "react";
import Loading from "@/components/shared/Loading";
import ValuationLoader from "@/components/mutual-fund/valuation/ValuationLoader";
import type { ValuationPageProps } from "@/types/valuation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Portfolio Valuation — Family Portfolio" };

export default function ValuationPage({ searchParams }: ValuationPageProps) {
  return (
    <Suspense
      fallback={
        <Loading
          title="Loading Portfolio Valuation"
          subtitle="Compiling valuation snapshots & scheme values..."
          className="min-h-screen"
        />
      }
    >
      <ValuationLoader searchParams={searchParams} />
    </Suspense>
  );
}
