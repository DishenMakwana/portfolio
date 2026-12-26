import { Suspense } from "react";
import Loading from "@/components/shared/Loading";
import BullionLoader from "@/components/bullion/BullionLoader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gold & Silver — Family Portfolio" };

export default function BullionPage() {
  return (
    <Suspense
      fallback={
        <Loading
          title="Loading Bullion Rates"
          subtitle="Fetching 24K gold & silver historical prices..."
          variant="page"
        />
      }
    >
      <BullionLoader />
    </Suspense>
  );
}
