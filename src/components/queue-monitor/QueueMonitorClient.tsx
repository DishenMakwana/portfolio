"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import HeaderClient from "@/components/shared/HeaderClient";
import QueueControlsBar from "@/components/queue-monitor/QueueControlsBar";
import QueueExecutionStream from "@/components/queue-monitor/QueueExecutionStream";
import QueueMvTelemetryTable from "@/components/queue-monitor/QueueMvTelemetryTable";
import QueueStateSection from "@/components/queue-monitor/QueueStateSection";
import QueueSummaryKpiCards from "@/components/queue-monitor/QueueSummaryKpiCards";
import QueueTriggerRefreshSection from "@/components/queue-monitor/QueueTriggerRefreshSection";
import {
  fetchQueueMonitorApi,
  triggerMvQueueRefreshApi,
} from "@/service/queueMonitorService";
import type { MvRefreshScope } from "@/types/overview";
import type {
  QueueMonitorClientProps,
  QueueMonitorSnapshot,
  QueueMvHealthStats,
} from "@/types/queueMonitor";

const POLL_INTERVAL_MS = 2000;

export default function QueueMonitorClient({
  initialData,
}: QueueMonitorClientProps) {
  const [snapshot, setSnapshot] = useState<QueueMonitorSnapshot>(initialData);
  const nowMs = new Date(snapshot.serverTime).getTime();
  const [autoPoll, setAutoPoll] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [triggeringScope, setTriggeringScope] = useState<MvRefreshScope | null>(
    null
  );

  const refreshNow = async () => {
    setIsFetching(true);
    const [res] = await Promise.all([
      fetchQueueMonitorApi(),
      new Promise<void>((resolve) => {
        setTimeout(resolve, 600);
      }),
    ]);
    if (res.success && res.data) {
      setSnapshot(res.data);
    }
    setIsFetching(false);
  };

  useEffect(() => {
    if (!autoPoll) return;
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void fetchQueueMonitorApi().then((res) => {
        if (res.success && res.data) {
          setSnapshot(res.data);
        }
      });
    }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [autoPoll]);

  const handleTriggerScope = async (scope: MvRefreshScope) => {
    setTriggeringScope(scope);
    const res = await triggerMvQueueRefreshApi(scope);
    setTriggeringScope(null);
    if (res.success && res.data) {
      toast.success(
        res.data.enqueued
          ? `Enqueued "${scope}" in background MV queue`
          : `"${scope}" is already queued`
      );
      void refreshNow();
    } else {
      toast.error(res.error || "Failed to enqueue MV refresh");
    }
  };

  const { mvQueue, navQueue, mvRecentJobs, combinedRecentJobs, mvMetadata } =
    snapshot;

  const mvHealthStats = useMemo<QueueMvHealthStats>(() => {
    const total = mvMetadata.length;
    const healthy = mvMetadata.filter((m) => m.status === "success").length;
    const slowCount = mvMetadata.filter((m) => m.lastDurationMs > 5000).length;
    const errorCount = mvMetadata.filter((m) => m.status !== "success").length;
    const maxDur = mvMetadata.reduce(
      (acc, m) => Math.max(acc, m.lastDurationMs),
      0
    );
    const totalRows = mvMetadata.reduce((acc, m) => acc + m.rowCount, 0);
    return { total, healthy, slowCount, errorCount, maxDur, totalRows };
  }, [mvMetadata]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <HeaderClient
        title="Queue Monitor"
        iconName="cpu"
        badge={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-mono border ${
              mvQueue.isRefreshing || !navQueue.isIdle
                ? "bg-sky-500/15 border-sky-500/40 text-sky-300"
                : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                mvQueue.isRefreshing || !navQueue.isIdle
                  ? "bg-sky-400 animate-pulse"
                  : "bg-emerald-400"
              }`}
            />
            {mvQueue.isRefreshing || !navQueue.isIdle ? "PROCESSING" : "IDLE"}
          </span>
        }
      />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        <QueueControlsBar
          serverTime={snapshot.serverTime}
          nowMs={nowMs}
          autoPoll={autoPoll}
          isFetching={isFetching}
          onToggleAutoPoll={() => setAutoPoll((v) => !v)}
          onRefresh={() => void refreshNow()}
        />

        <QueueSummaryKpiCards
          mvQueue={mvQueue}
          navQueue={navQueue}
          mvHealthStats={mvHealthStats}
          combinedRecentJobsCount={combinedRecentJobs.length}
          nowMs={nowMs}
        />

        <QueueStateSection
          mvQueue={mvQueue}
          navQueue={navQueue}
          nowMs={nowMs}
        />

        <QueueTriggerRefreshSection
          scopeOptions={snapshot.scopeOptions}
          triggeringScope={triggeringScope}
          onTriggerScope={(scope) => void handleTriggerScope(scope)}
        />

        <QueueExecutionStream
          mvQueue={mvQueue}
          navQueue={navQueue}
          mvRecentJobs={mvRecentJobs}
          combinedRecentJobs={combinedRecentJobs}
        />

        <QueueMvTelemetryTable
          mvMetadata={mvMetadata}
          mvHealthStats={mvHealthStats}
          nowMs={nowMs}
        />
      </main>
    </div>
  );
}
