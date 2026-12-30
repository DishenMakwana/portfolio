import { Suspense } from "react";
import Loading from "@/components/shared/Loading";
import QueueMonitorLoader from "@/components/queue-monitor/QueueMonitorLoader";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Queue Monitor",
};

export default function QueueMonitorPage() {
  return (
    <Suspense
      fallback={
        <Loading
          title="Loading Queue Monitor"
          subtitle="Fetching live queue state & MV telemetry..."
          variant="page"
        />
      }
    >
      <QueueMonitorLoader />
    </Suspense>
  );
}
