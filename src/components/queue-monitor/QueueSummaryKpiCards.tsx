import { Activity, Clock, Database, Zap } from "lucide-react";
import SectionAnchor from "@/components/shared/SectionAnchor";
import { formatDurationMs, formatRelativeIso } from "@/helpers/queueFormatting";
import type { QueueSummaryKpiCardsProps } from "@/types/queueMonitor";

export default function QueueSummaryKpiCards({
  mvQueue,
  navQueue,
  mvHealthStats,
  combinedRecentJobsCount,
  nowMs,
}: QueueSummaryKpiCardsProps) {
  return (
    <SectionAnchor id="summary" label="Queue & Telemetry Summary">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>MV Refresh Worker</span>
            <Activity className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-semibold font-mono text-slate-100">
              {mvQueue.isRefreshing ? "ACTIVE" : "IDLE"}
            </span>
            {mvQueue.activeScope && (
              <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[11px] font-mono text-sky-300">
                {mvQueue.activeScope}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs text-slate-500 font-mono">
            Queued: {mvQueue.queuedScopes.length} | Last:{" "}
            {formatRelativeIso(mvQueue.lastCompletedAt, nowMs)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>NAV / Price Fetch Queue</span>
            <Zap className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-semibold font-mono text-slate-100">
              {navQueue.isIdle ? "IDLE" : `${navQueue.pendingCount} PENDING`}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 font-mono break-all">
            {navQueue.activeKey
              ? `Active: ${navQueue.activeKey}`
              : "300ms spacing | 0 active keys"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Materialized Views Health</span>
            <Database className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-semibold font-mono text-emerald-300">
              {mvHealthStats.healthy} / {mvHealthStats.total}
            </span>
            <span className="text-xs text-slate-400">healthy</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 font-mono">
            {mvHealthStats.totalRows.toLocaleString("en-IN")} total rows
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Max MV Refresh Latency</span>
            <Clock className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-semibold font-mono text-slate-100">
              {formatDurationMs(mvHealthStats.maxDur)}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 font-mono">
            Recent jobs tracked: {combinedRecentJobsCount}
          </p>
        </div>
      </div>
    </SectionAnchor>
  );
}
