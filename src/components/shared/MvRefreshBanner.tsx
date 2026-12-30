"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { fetchMvRefreshStatusApi } from "@/service/queueMonitorService";
import type { MvRefreshQueueStatus, MvRefreshScope } from "@/types/overview";

const POLL_INTERVAL_MS = 3000;

const SCOPE_LABELS: Record<MvRefreshScope, string> = {
  mf_holdings_upload: "Mutual Fund Holdings",
  mf_tx_upload: "Mutual Fund Transactions",
  zerodha_holdings_upload: "Zerodha Holdings",
  zerodha_tx_upload: "Zerodha Transactions",
  msfl_holdings_upload: "MSFL Holdings",
  nav_sync: "NAV & Price Sync",
  full: "Full Portfolio Analytics",
};

/**
 * Global slim status strip that polls /api/mv-refresh-status while background
 * Materialized View refreshes are active and triggers router.refresh() on completion.
 */
export default function MvRefreshBanner() {
  const router = useRouter();
  const [queueStatus, setQueueStatus] = useState<MvRefreshQueueStatus | null>(
    null
  );
  const wasRefreshingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const res = await fetchMvRefreshStatusApi();
        if (!res.success || !res.data || cancelled) return;
        const next = res.data.queue;
        setQueueStatus(next);

        if (wasRefreshingRef.current && !next.isRefreshing) {
          wasRefreshingRef.current = false;
          if (next.lastError) {
            toast.error(`Analytics sync warning: ${next.lastError}`);
          } else {
            toast.success("Analytics views updated");
          }
          router.refresh();
          return;
        }

        if (next.isRefreshing) {
          wasRefreshingRef.current = true;
          timerRef.current = setTimeout(() => {
            void poll();
          }, POLL_INTERVAL_MS);
        }
      } catch {
        // Ignore transient network errors during background poll
      }
    }

    void poll();

    const handleStart = (event: Event) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      const custom = event as CustomEvent<{ scope?: MvRefreshScope }>;
      const hintedScope = custom.detail?.scope ?? null;
      setQueueStatus((prev) => ({
        isRefreshing: true,
        activeScope: prev?.activeScope ?? hintedScope,
        queuedScopes: prev?.queuedScopes ?? [],
        lastCompletedAt: prev?.lastCompletedAt ?? null,
        lastError: null,
      }));
      wasRefreshingRef.current = true;
      void poll();
    };

    window.addEventListener("mv-refresh-started", handleStart);
    return () => {
      cancelled = true;
      window.removeEventListener("mv-refresh-started", handleStart);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [router]);

  if (!queueStatus?.isRefreshing) {
    return null;
  }

  const activeLabel = queueStatus.activeScope
    ? SCOPE_LABELS[queueStatus.activeScope]
    : "Analytics Views";
  const queuedCount = queueStatus.queuedScopes.length;

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full bg-emerald-950/80 border-b border-emerald-500/30 px-4 py-1.5 text-xs text-emerald-200 flex items-center justify-center gap-2 backdrop-blur-sm"
    >
      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400 shrink-0" />
      <span>
        Syncing <strong className="font-medium">{activeLabel}</strong> analytics
        in background
        {queuedCount > 0 ? ` (+${queuedCount} queued)` : ""}…
      </span>
    </div>
  );
}
