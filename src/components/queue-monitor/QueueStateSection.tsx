"use client";

import { useState } from "react";
import { Code2, Terminal } from "lucide-react";
import SectionAnchor from "@/components/shared/SectionAnchor";
import { formatRelativeIso } from "@/helpers/queueFormatting";
import type { QueueStateSectionProps } from "@/types/queueMonitor";

export default function QueueStateSection({
  mvQueue,
  navQueue,
  nowMs,
}: QueueStateSectionProps) {
  const [showRawJson, setShowRawJson] = useState(false);

  return (
    <SectionAnchor id="queue-state" label="In-Memory Queue State">
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              In-Memory Queue State
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowRawJson((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-mono transition ${
              showRawJson
                ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300"
                : "border-slate-700 bg-slate-950/60 text-slate-400 hover:text-slate-200"
            }`}
          >
            <Code2 className="h-3 w-3" />
            {showRawJson ? "Structured" : "Raw JSON"}
          </button>
        </div>

        {showRawJson ? (
          <pre className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
            {JSON.stringify(
              {
                mvQueue,
                navQueue: {
                  isIdle: navQueue.isIdle,
                  activeKey: navQueue.activeKey,
                  pendingCount: navQueue.pendingCount,
                  queuedKeys: navQueue.queuedKeys,
                },
              },
              null,
              2
            )}
          </pre>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* MV Queue Card */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">
                  MV Refresh Queue (fastq · concurrency 1)
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-mono ${
                    mvQueue.isRefreshing
                      ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                      : "bg-emerald-500/10 text-emerald-300 border border-emerald-500/30"
                  }`}
                >
                  {mvQueue.isRefreshing ? "RUNNING" : "IDLE"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="rounded bg-slate-900/80 px-2.5 py-1.5">
                  <span className="block text-[10px] text-slate-500">
                    Active Scope
                  </span>
                  <span className="text-slate-200">
                    {mvQueue.activeScope ?? "none"}
                  </span>
                </div>
                <div className="rounded bg-slate-900/80 px-2.5 py-1.5">
                  <span className="block text-[10px] text-slate-500">
                    Last Completed
                  </span>
                  <span className="text-slate-200">
                    {formatRelativeIso(mvQueue.lastCompletedAt, nowMs)}
                  </span>
                </div>
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Queued Scopes:{" "}
                {mvQueue.queuedScopes.length > 0 ? (
                  <span className="text-amber-300">
                    {mvQueue.queuedScopes.join(" → ")}
                  </span>
                ) : (
                  <span className="text-slate-500">[] (empty)</span>
                )}
              </div>
              {mvQueue.lastError && (
                <div className="rounded bg-rose-500/10 border border-rose-500/30 px-2.5 py-1.5 text-[11px] font-mono text-rose-300 break-words">
                  Last Error: {mvQueue.lastError}
                </div>
              )}
            </div>

            {/* NAV Queue Card */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">
                  NAV Fetch Queue (fastq · 300ms spacing)
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-mono ${
                    !navQueue.isIdle
                      ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                      : "bg-emerald-500/10 text-emerald-300 border border-emerald-500/30"
                  }`}
                >
                  {navQueue.isIdle ? "IDLE" : "ACTIVE"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="rounded bg-slate-900/80 px-2.5 py-1.5">
                  <span className="block text-[10px] text-slate-500">
                    Active Key
                  </span>
                  <span className="text-slate-200 break-all">
                    {navQueue.activeKey ?? "none"}
                  </span>
                </div>
                <div className="rounded bg-slate-900/80 px-2.5 py-1.5">
                  <span className="block text-[10px] text-slate-500">
                    Pending Count
                  </span>
                  <span className="text-slate-200">
                    {navQueue.pendingCount}
                  </span>
                </div>
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Queued Keys:{" "}
                {navQueue.queuedKeys.length > 0 ? (
                  <span className="text-amber-300 break-all">
                    {navQueue.queuedKeys.join(", ")}
                  </span>
                ) : (
                  <span className="text-slate-500">[] (empty)</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </SectionAnchor>
  );
}
