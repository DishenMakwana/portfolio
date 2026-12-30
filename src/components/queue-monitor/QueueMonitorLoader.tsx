import { getQueueMonitorSnapshot } from "@/lib/mvRefreshManager";
import QueueMonitorClient from "@/components/queue-monitor/QueueMonitorClient";

export default async function QueueMonitorLoader() {
  const initialData = await getQueueMonitorSnapshot();
  return <QueueMonitorClient initialData={initialData} />;
}
