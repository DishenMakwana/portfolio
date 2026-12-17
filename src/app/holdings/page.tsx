import { Suspense } from "react";
import Loading from "@/components/shared/Loading";
import HoldingsLoader from "@/components/mutual-fund/holdings/HoldingsLoader";
import type { PageProps } from "@/types/holdings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Holdings" };

export default function HoldingsPage({ searchParams }: PageProps) {
  return (
    <Suspense
      fallback={
        <Loading
          title="Loading Holdings"
          subtitle="Calculating fund XIRR, alpha & performance metrics..."
          className="min-h-screen"
        />
      }
    >
      <HoldingsLoader searchParams={searchParams} />
    </Suspense>
  );
}
