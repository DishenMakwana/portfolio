import { Suspense } from "react";
import Loading from "@/components/shared/Loading";
import IpoLoader from "@/components/ipo/IpoLoader";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Allotted IPOs Portfolio",
  description:
    "Track, audit, and analyze realized gains and multi-Trn executions from allotted IPOs across Demat accounts.",
};

export default function IpoPage() {
  return (
    <Suspense
      fallback={
        <Loading
          title="Loading Allotted IPOs"
          subtitle="Retrieving allotment history & trade executions..."
          variant="page"
        />
      }
    >
      <IpoLoader />
    </Suspense>
  );
}
