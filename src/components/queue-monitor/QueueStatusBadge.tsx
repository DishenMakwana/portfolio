import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import type { QueueStatusBadgeProps } from "@/types/queueMonitor";

export default function QueueStatusBadge({ status }: QueueStatusBadgeProps) {
  if (status === "running") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 border border-sky-500/30 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
        <Loader2 className="h-3 w-3 animate-spin" />
        RUNNING
      </span>
    );
  }
  if (status === "success") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        SUCCESS
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 text-[11px] font-medium text-rose-300">
      <XCircle className="h-3 w-3" />
      ERROR
    </span>
  );
}
