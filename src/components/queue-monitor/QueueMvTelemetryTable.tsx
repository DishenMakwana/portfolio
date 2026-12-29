"use client";

import { useMemo, useState } from "react";
import { Database } from "lucide-react";
import QueueStatusBadge from "@/components/queue-monitor/QueueStatusBadge";
import SectionAnchor from "@/components/shared/SectionAnchor";
import { MV_TELEMETRY_SORT_FIELDS, MV_TIER_MAP } from "@/data/queueMonitor";
import {
  formatDurationMs,
  formatExactIso,
  formatRelativeIso,
} from "@/helpers/queueFormatting";
import { useTableSort } from "@/hooks/useTableSort";
import type {
  MvTelemetryFilter,
  MvTelemetrySortField,
  QueueMvTelemetryTableProps,
} from "@/types/queueMonitor";

export default function QueueMvTelemetryTable({
  mvMetadata,
  mvHealthStats,
  nowMs,
}: QueueMvTelemetryTableProps) {
  const [telemetryFilter, setTelemetryFilter] =
    useState<MvTelemetryFilter>("all");
  const { sortField, sortOrder, handleSort, renderSortIcon } =
    useTableSort<MvTelemetrySortField>({
      defaultField: "lastRefreshedAt",
      defaultOrder: "desc",
      allowedFields: MV_TELEMETRY_SORT_FIELDS,
    });

  const filteredSortedMetadata = useMemo(() => {
    const filtered = mvMetadata.filter((row) => {
      if (telemetryFilter === "slow") return row.lastDurationMs > 5000;
      if (telemetryFilter === "errors") return row.status !== "success";
      return true;
    });

    const dir = sortOrder === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortField) {
        case "viewName":
          return a.viewName.localeCompare(b.viewName) * dir;
        case "triggerSource":
          return a.triggerSource.localeCompare(b.triggerSource) * dir;
        case "rowCount":
          return (a.rowCount - b.rowCount) * dir;
        case "lastDurationMs":
          return (a.lastDurationMs - b.lastDurationMs) * dir;
        case "status":
          return a.status.localeCompare(b.status) * dir;
        case "lastRefreshedAt":
        default: {
          const timeA = a.lastRefreshedAt
            ? new Date(a.lastRefreshedAt).getTime()
            : 0;
          const timeB = b.lastRefreshedAt
            ? new Date(b.lastRefreshedAt).getTime()
            : 0;
          return (timeA - timeB) * dir;
        }
      }
    });
  }, [mvMetadata, telemetryFilter, sortField, sortOrder]);

  const maxMetadataDuration = Math.max(1, mvHealthStats.maxDur);

  return (
    <SectionAnchor
      id="mv-telemetry"
      label="PostgreSQL Materialized View Telemetry"
    >
      <div className="rounded-xl border border-slate-800/80 bg-slate-900/60">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-4 py-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              PostgreSQL Materialized View Telemetry (
              <code className="font-mono text-xs text-emerald-300">
                portfolio.mv_refresh_metadata
              </code>
              )
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[11px]">
              <button
                type="button"
                onClick={() => setTelemetryFilter("all")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  telemetryFilter === "all"
                    ? "bg-slate-800 text-slate-100"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                All ({mvHealthStats.total})
              </button>
              <button
                type="button"
                onClick={() => setTelemetryFilter("slow")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  telemetryFilter === "slow"
                    ? "bg-amber-500/20 text-amber-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Slow &gt;5s ({mvHealthStats.slowCount})
              </button>
              <button
                type="button"
                onClick={() => setTelemetryFilter("errors")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  telemetryFilter === "errors"
                    ? "bg-rose-500/20 text-rose-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Errors ({mvHealthStats.errorCount})
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 font-mono uppercase text-[11px]">
              <tr>
                <th
                  onClick={() => handleSort("viewName")}
                  className="group cursor-pointer select-none px-4 py-2.5 hover:text-slate-200 transition"
                >
                  <span className="inline-flex items-center gap-1">
                    Tier & Materialized View
                    {renderSortIcon("viewName")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("triggerSource")}
                  className="group cursor-pointer select-none px-4 py-2.5 hover:text-slate-200 transition"
                >
                  <span className="inline-flex items-center gap-1">
                    Trigger Source
                    {renderSortIcon("triggerSource")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("rowCount")}
                  className="group cursor-pointer select-none px-4 py-2.5 text-right hover:text-slate-200 transition"
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    Rows
                    {renderSortIcon("rowCount")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("lastDurationMs")}
                  className="group cursor-pointer select-none px-4 py-2.5 hover:text-slate-200 transition"
                >
                  <span className="inline-flex items-center gap-1">
                    Duration
                    {renderSortIcon("lastDurationMs")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("lastRefreshedAt")}
                  className="group cursor-pointer select-none px-4 py-2.5 hover:text-slate-200 transition"
                >
                  <span className="inline-flex items-center gap-1">
                    Last Refreshed
                    {renderSortIcon("lastRefreshedAt")}
                  </span>
                </th>
                <th
                  onClick={() => handleSort("status")}
                  className="group cursor-pointer select-none px-4 py-2.5 hover:text-slate-200 transition"
                >
                  <span className="inline-flex items-center gap-1">
                    Status
                    {renderSortIcon("status")}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredSortedMetadata.map((row) => {
                const pct = Math.min(
                  100,
                  Math.max(4, (row.lastDurationMs / maxMetadataDuration) * 100)
                );
                const tier = MV_TIER_MAP[row.viewName] ?? "MV";
                return (
                  <tr
                    key={row.viewName}
                    className="hover:bg-slate-800/30 transition"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-indigo-500/15 border border-indigo-500/30 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                          {tier}
                        </span>
                        <span className="font-mono text-slate-200 font-medium">
                          {row.viewName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                        {row.triggerSource}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {row.rowCount.toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-2.5 min-w-[180px]">
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              row.lastDurationMs > 30000
                                ? "bg-amber-400"
                                : row.lastDurationMs > 5000
                                  ? "bg-sky-400"
                                  : "bg-emerald-400"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-slate-200 w-16 text-right">
                          {formatDurationMs(row.lastDurationMs)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      <div className="text-slate-200">
                        {formatRelativeIso(row.lastRefreshedAt, nowMs)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {formatExactIso(row.lastRefreshedAt)}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <QueueStatusBadge status={row.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </SectionAnchor>
  );
}
