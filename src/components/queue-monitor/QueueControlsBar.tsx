import { Pause, Play, RefreshCw, Server } from "lucide-react";
import { formatRelativeIso } from "@/helpers/queueFormatting";
import type { QueueControlsBarProps } from "@/types/queueMonitor";

export default function QueueControlsBar({
  serverTime,
  nowMs,
  autoPoll,
  isFetching,
  onToggleAutoPoll,
  onRefresh,
}: QueueControlsBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 px-4 py-3">
      <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
        <Server className="h-4 w-4 text-indigo-400" />
        <span>In-Process fastq Workers (concurrency: 1)</span>
        <span className="text-slate-600">|</span>
        <span>Updated {formatRelativeIso(serverTime, nowMs)}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleAutoPoll}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            autoPoll
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              : "border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800"
          }`}
        >
          {autoPoll ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          {autoPoll ? "Live 2s Poll: ON" : "Live 2s Poll: PAUSED"}
        </button>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700/80 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>
    </div>
  );
}
