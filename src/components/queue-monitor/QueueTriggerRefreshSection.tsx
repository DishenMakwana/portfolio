import { Loader2, Zap } from "lucide-react";
import SectionAnchor from "@/components/shared/SectionAnchor";
import type { QueueTriggerRefreshSectionProps } from "@/types/queueMonitor";

export default function QueueTriggerRefreshSection({
  scopeOptions,
  triggeringScope,
  onTriggerScope,
}: QueueTriggerRefreshSectionProps) {
  return (
    <SectionAnchor id="trigger-refresh" label="Trigger Scoped MV Refresh">
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Trigger Scoped MV Refresh
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            POST /api/queue-monitor
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {scopeOptions.map((opt) => (
            <button
              key={opt.scope}
              type="button"
              disabled={triggeringScope === opt.scope}
              onClick={() => onTriggerScope(opt.scope)}
              className={`rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-left hover:border-indigo-500/50 hover:bg-slate-900 transition disabled:opacity-50 space-y-2 flex flex-col justify-start ${
                opt.scope === "nav_sync" ? "md:col-span-2 lg:col-span-3" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="text-xs font-semibold text-slate-100">
                  {opt.label}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-300">
                    {opt.viewCount} MVs
                  </span>
                  {triggeringScope === opt.scope ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                  ) : (
                    <Zap className="h-3.5 w-3.5 text-indigo-400" />
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {opt.views.map((v) => (
                  <span
                    key={v}
                    className="rounded bg-slate-900 border border-slate-800/90 px-1.5 py-0.5 text-[10px] font-mono text-slate-400"
                  >
                    {v.replace(/^mv_all_/, "")}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      </div>
    </SectionAnchor>
  );
}
