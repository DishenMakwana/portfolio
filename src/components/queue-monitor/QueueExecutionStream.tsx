"use client";

import { useState } from "react";
import { Layers } from "lucide-react";
import QueueStatusBadge from "@/components/queue-monitor/QueueStatusBadge";
import SectionAnchor from "@/components/shared/SectionAnchor";
import { formatDurationMs, formatExactIso } from "@/helpers/queueFormatting";
import type {
  QueueExecutionStreamProps,
  QueueStreamTab,
} from "@/types/queueMonitor";

export default function QueueExecutionStream({
  mvQueue,
  navQueue,
  mvRecentJobs,
  combinedRecentJobs,
}: QueueExecutionStreamProps) {
  const [activeStreamTab, setActiveStreamTab] = useState<QueueStreamTab>("mv");

  const activeStreamJobs =
    activeStreamTab === "mv"
      ? mvRecentJobs
      : activeStreamTab === "nav"
        ? navQueue.recentTasks
        : combinedRecentJobs;

  return (
    <SectionAnchor id="execution-stream" label="Live Queue & Execution Stream">
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Live Queue & Execution Stream
            </h2>
          </div>
          <div className="flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setActiveStreamTab("mv")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                activeStreamTab === "mv"
                  ? "bg-slate-800 text-slate-100"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              MV Queue ({mvRecentJobs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveStreamTab("nav")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                activeStreamTab === "nav"
                  ? "bg-slate-800 text-slate-100"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              NAV Queue ({navQueue.recentTasks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveStreamTab("history")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                activeStreamTab === "history"
                  ? "bg-slate-800 text-slate-100"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All Runs ({combinedRecentJobs.length})
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2">
          {activeStreamTab === "mv" && mvQueue.isRefreshing && (
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-sky-300">
                  ACTIVE WORKER: {mvQueue.activeScope}
                </span>
                <QueueStatusBadge status="running" />
              </div>
              {mvQueue.queuedScopes.length > 0 && (
                <div className="text-xs text-slate-300 font-mono">
                  Pending FIFO: {mvQueue.queuedScopes.join(" → ")}
                </div>
              )}
            </div>
          )}

          {activeStreamTab === "nav" && !navQueue.isIdle && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-amber-300">
                  ACTIVE KEY: {navQueue.activeKey ?? "draining"}
                </span>
                <QueueStatusBadge status="running" />
              </div>
              {navQueue.queuedKeys.length > 0 && (
                <p className="text-xs text-slate-300 font-mono break-all">
                  Queued ({navQueue.queuedKeys.length}):{" "}
                  {navQueue.queuedKeys.join(", ")}
                </p>
              )}
            </div>
          )}

          {activeStreamJobs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 py-6 text-center text-xs text-slate-500">
              No jobs executed in this server process yet. Upload a statement or
              trigger a scope above to observe live execution.
            </div>
          ) : (
            activeStreamJobs.map((job) => (
              <div
                key={job.id}
                className="rounded-lg border border-slate-800/90 bg-slate-950/60 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-100">
                      {job.name}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-300">
                      {job.triggerSource}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500">
                    {job.id} · started {formatExactIso(job.startedAt)} ·
                    finished {formatExactIso(job.finishedAt)}
                  </p>
                  {job.error && (
                    <p className="text-[11px] text-rose-400 font-mono break-words">
                      {job.error}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs text-slate-200 tabular-nums">
                    {formatDurationMs(job.durationMs)}
                  </span>
                  <QueueStatusBadge status={job.status} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </SectionAnchor>
  );
}
