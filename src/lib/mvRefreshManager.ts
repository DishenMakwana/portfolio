import fastq from "fastq";
import { desc, sql } from "drizzle-orm";
import { db } from "@/db/db";
import { mvRefreshMetadata } from "@/db/schema";
import { clearAthCache } from "@/lib/athService";
import { clearPendingMvReads } from "@/lib/mvMetricsService";
import { backgroundNavQueue } from "@/lib/backgroundQueue";
import {
  completeQueueExecutionLog,
  getRecentQueueExecutionLogs,
  insertQueueExecutionLog,
} from "@/lib/queueExecutionLogService";
import { getGlobalCache } from "@/lib/cacheRegistry";
import type {
  MvRefreshMetadataRow,
  MvRefreshQueueHolder,
  MvRefreshQueueStatus,
  MvRefreshQueueTask,
  MvRefreshScope,
  MvRefreshState,
} from "@/types/overview";
import type {
  QueueJobHistoryEntry,
  QueueMonitorSnapshot,
} from "@/types/queueMonitor";

const DB_SCHEMA = process.env.DB_SCHEMA || "portfolio";
const MV_REFRESH_DEBOUNCE_MS = 3000;

const SCOPE_TIERS: Record<MvRefreshScope, string[][]> = {
  mf_holdings_upload: [
    [
      "mv_mf_holdings_metrics",
      "mv_all_allocation_breakdown",
      "mv_all_audit_reconciliation",
      "mv_all_look_through_holdings",
      "mv_all_scheme_daily_returns",
      "mv_all_journey_daily",
    ],
    ["mv_all_holdings_metrics", "mv_all_fund_overlap_pairs"],
    [
      "mv_all_portfolio_summary",
      "mv_all_portfolio_risk_metrics",
      "mv_all_switch_advisor",
      "mv_all_fy_performance",
    ],
    ["mv_all_nifty_trajectory"],
  ],
  mf_tx_upload: [
    [
      "mv_all_audit_reconciliation",
      "mv_all_tax_harvesting_lots",
      "mv_all_fy_performance",
      "mv_mf_holdings_metrics",
      "mv_all_journey_daily",
    ],
    ["mv_all_holdings_metrics"],
    ["mv_all_portfolio_summary", "mv_all_switch_advisor"],
    ["mv_all_nifty_trajectory"],
  ],
  zerodha_holdings_upload: [
    [
      "mv_zerodha_holdings_metrics",
      "mv_all_allocation_breakdown",
      "mv_all_audit_reconciliation",
      "mv_all_look_through_holdings",
    ],
    ["mv_all_holdings_metrics", "mv_all_fund_overlap_pairs"],
    [
      "mv_all_portfolio_summary",
      "mv_all_portfolio_risk_metrics",
      "mv_all_switch_advisor",
      "mv_all_fy_performance",
    ],
    ["mv_all_nifty_trajectory"],
  ],
  zerodha_tx_upload: [
    [
      "mv_all_audit_reconciliation",
      "mv_all_tax_harvesting_lots",
      "mv_all_fy_performance",
      "mv_zerodha_holdings_metrics",
    ],
    ["mv_all_holdings_metrics"],
    ["mv_all_portfolio_summary", "mv_all_switch_advisor"],
    ["mv_all_nifty_trajectory"],
  ],
  msfl_holdings_upload: [
    ["mv_msfl_holdings_metrics", "mv_all_allocation_breakdown"],
    ["mv_all_holdings_metrics"],
    ["mv_all_portfolio_summary", "mv_all_portfolio_risk_metrics"],
    ["mv_all_nifty_trajectory"],
  ],
  nav_sync: [
    [
      "mv_all_52w_range",
      "mv_all_latest_nav",
      "mv_all_rolling_summary",
      "mv_all_yoy_returns",
      "mv_all_rolling_series",
    ],
    [
      "mv_all_trailing_returns",
      "mv_all_advanced_ratios",
      "mv_all_fy_performance",
      "mv_mf_holdings_metrics",
      "mv_zerodha_holdings_metrics",
      "mv_msfl_holdings_metrics",
      "mv_all_tax_harvesting_lots",
      "mv_all_scheme_daily_returns",
      "mv_all_journey_daily",
    ],
    ["mv_all_holdings_metrics"],
    [
      "mv_all_portfolio_summary",
      "mv_all_portfolio_risk_metrics",
      "mv_all_switch_advisor",
    ],
    ["mv_all_nifty_trajectory"],
  ],
  full: [
    [
      "mv_all_52w_range",
      "mv_all_latest_nav",
      "mv_all_rolling_summary",
      "mv_all_yoy_returns",
      "mv_all_rolling_series",
    ],
    [
      "mv_all_trailing_returns",
      "mv_all_advanced_ratios",
      "mv_all_fy_performance",
      "mv_all_allocation_breakdown",
      "mv_all_audit_reconciliation",
      "mv_mf_holdings_metrics",
      "mv_zerodha_holdings_metrics",
      "mv_msfl_holdings_metrics",
      "mv_all_tax_harvesting_lots",
      "mv_all_look_through_holdings",
      "mv_all_scheme_daily_returns",
      "mv_all_journey_daily",
    ],
    ["mv_all_holdings_metrics", "mv_all_fund_overlap_pairs"],
    [
      "mv_all_portfolio_summary",
      "mv_all_portfolio_risk_metrics",
      "mv_all_switch_advisor",
    ],
    ["mv_all_nifty_trajectory"],
  ],
};

const globalForMvRefresh = globalThis as typeof globalThis & {
  __mvRefreshState?: MvRefreshState;
  __mvRefreshQueue?: MvRefreshQueueHolder;
};

const MAX_RECENT_MV_JOBS = 30;
let mvJobSeq = 0;

function getMvRefreshQueue(): MvRefreshQueueHolder {
  if (!globalForMvRefresh.__mvRefreshQueue) {
    const holder: MvRefreshQueueHolder = {
      queue: null as unknown as fastq.queueAsPromised<MvRefreshQueueTask>,
      activeScope: null,
      queuedScopes: [],
      lastCompletedAt: null,
      lastError: null,
      recentJobs: [],
    };
    holder.queue = fastq.promise(async (task: MvRefreshQueueTask) => {
      const idx = holder.queuedScopes.indexOf(task.scope);
      if (idx !== -1) {
        holder.queuedScopes.splice(idx, 1);
      }
      holder.activeScope = task.scope;
      const startedMs = performance.now();
      const startedAt = new Date().toISOString();
      const jobEntry: QueueJobHistoryEntry = {
        id: `mv-${++mvJobSeq}`,
        name: task.scope,
        triggerSource: task.triggerSource,
        status: "running",
        enqueuedAt: startedAt,
        startedAt,
        finishedAt: null,
        durationMs: null,
        error: null,
      };
      holder.recentJobs.unshift(jobEntry);
      if (holder.recentJobs.length > MAX_RECENT_MV_JOBS) {
        holder.recentJobs.length = MAX_RECENT_MV_JOBS;
      }
      const dbLogPromise = insertQueueExecutionLog({
        queueType: "mv",
        jobName: task.scope,
        triggerSource: task.triggerSource,
        enqueuedAt: startedAt,
        startedAt,
      });

      try {
        await refreshMaterializedViewsForScope(task.scope, task.triggerSource);
        if (task.onComplete) {
          await task.onComplete();
        }
        const nowIso = new Date().toISOString();
        holder.lastCompletedAt = nowIso;
        holder.lastError = null;
        jobEntry.status = "success";
        jobEntry.finishedAt = nowIso;
        jobEntry.durationMs = Math.max(
          1,
          Math.round(performance.now() - startedMs)
        );
        const logId = await dbLogPromise;
        await completeQueueExecutionLog(logId, {
          status: "success",
          finishedAt: nowIso,
          durationMs: jobEntry.durationMs,
          error: null,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "MV refresh failed";
        holder.lastError = msg;
        jobEntry.status = "error";
        jobEntry.error = msg;
        jobEntry.finishedAt = new Date().toISOString();
        jobEntry.durationMs = Math.max(
          1,
          Math.round(performance.now() - startedMs)
        );
        const logId = await dbLogPromise;
        await completeQueueExecutionLog(logId, {
          status: "error",
          finishedAt: jobEntry.finishedAt,
          durationMs: jobEntry.durationMs,
          error: msg,
        });
        console.error(
          `[MvRefreshQueue] Error refreshing scope ${task.scope}:`,
          err
        );
      } finally {
        holder.activeScope = null;
      }
    }, 1);
    globalForMvRefresh.__mvRefreshQueue = holder;
  }
  const existing = globalForMvRefresh.__mvRefreshQueue;
  if (existing) {
    if (!Array.isArray(existing.recentJobs)) {
      existing.recentJobs = [];
    }
    return existing;
  }
  return globalForMvRefresh.__mvRefreshQueue!;
}

/**
 * Enqueues a non-blocking, serialized background MV refresh for the given scope.
 * Duplicate pending scopes are coalesced so repeated uploads do not stack up.
 */
export function enqueueMvRefresh(
  scope: MvRefreshScope,
  triggerSource: string = scope,
  onComplete?: () => Promise<void>
): boolean {
  const holder = getMvRefreshQueue();
  if (holder.queuedScopes.includes(scope)) {
    return false;
  }
  holder.queuedScopes.push(scope);
  void holder.queue.push({ scope, triggerSource, onComplete });
  return true;
}

/**
 * Returns the live status of the background MV refresh queue.
 */
export function getMvRefreshQueueStatus(): MvRefreshQueueStatus {
  const holder = getMvRefreshQueue();
  return {
    isRefreshing: holder.activeScope !== null || holder.queuedScopes.length > 0,
    activeScope: holder.activeScope,
    queuedScopes: [...holder.queuedScopes],
    lastCompletedAt: holder.lastCompletedAt,
    lastError: holder.lastError,
  };
}

const MV_METADATA_CACHE_TTL_MS = 5000;
const mvMetadataCache = getGlobalCache<
  string,
  { rows: MvRefreshMetadataRow[]; timestamp: number }
>("mv:metadataCache");
const inFlightMvMetadata = getGlobalCache<
  string,
  Promise<MvRefreshMetadataRow[]>
>("mv:inFlightMetadata");

function clearMvMetadataCache(): void {
  mvMetadataCache.clear();
  inFlightMvMetadata.clear();
}

/**
 * Fetches portfolio.mv_refresh_metadata with a short 5s local cache + in-flight deduplication
 * so 2s/3s Queue Monitor & banner polling does not hit Postgres repeatedly when idle.
 */
export async function getCachedMvMetadata(): Promise<MvRefreshMetadataRow[]> {
  const cached = mvMetadataCache.get("all");
  const now = Date.now();
  if (cached && now - cached.timestamp < MV_METADATA_CACHE_TTL_MS) {
    return cached.rows;
  }

  const pending = inFlightMvMetadata.get("all");
  if (pending) return pending;

  const promise = (async (): Promise<MvRefreshMetadataRow[]> => {
    try {
      const rows = await db
        .select({
          viewName: mvRefreshMetadata.viewName,
          lastRefreshedAt: mvRefreshMetadata.lastRefreshedAt,
          lastDurationMs: mvRefreshMetadata.lastDurationMs,
          rowCount: mvRefreshMetadata.rowCount,
          triggerSource: mvRefreshMetadata.triggerSource,
          status: mvRefreshMetadata.status,
        })
        .from(mvRefreshMetadata)
        .orderBy(desc(mvRefreshMetadata.lastRefreshedAt));

      const mapped: MvRefreshMetadataRow[] = rows.map((r) => ({
        viewName: r.viewName,
        lastRefreshedAt:
          r.lastRefreshedAt instanceof Date
            ? r.lastRefreshedAt.toISOString()
            : String(r.lastRefreshedAt),
        lastDurationMs: r.lastDurationMs,
        rowCount: r.rowCount,
        triggerSource: r.triggerSource,
        status: r.status,
      }));
      mvMetadataCache.set("all", { rows: mapped, timestamp: Date.now() });
      return mapped;
    } catch (err: unknown) {
      console.error("[getCachedMvMetadata] Metadata query failed:", err);
      return cached?.rows ?? [];
    } finally {
      inFlightMvMetadata.delete("all");
    }
  })();

  inFlightMvMetadata.set("all", promise);
  return promise;
}

/**
 * Returns a unified observability snapshot of both background queues and PostgreSQL mv_refresh_metadata.
 */
export async function getQueueMonitorSnapshot(): Promise<QueueMonitorSnapshot> {
  getMvRefreshQueue();
  const mvQueue = getMvRefreshQueueStatus();
  const navQueueState =
    typeof backgroundNavQueue.getStatus === "function"
      ? backgroundNavQueue.getStatus()
      : {
          isIdle: backgroundNavQueue.isIdle,
          activeKey: null,
          pendingCount: backgroundNavQueue.size,
          queuedKeys: [],
          recentTasks: [],
        };

  const [mvRecentJobs, navRecentTasks, combinedRecentJobs, mvMetadata] =
    await Promise.all([
      getRecentQueueExecutionLogs("mv", 10),
      getRecentQueueExecutionLogs("nav", 10),
      getRecentQueueExecutionLogs(undefined, 10),
      getCachedMvMetadata(),
    ]);

  return {
    serverTime: new Date().toISOString(),
    mvQueue,
    mvRecentJobs,
    combinedRecentJobs,
    navQueue: {
      ...navQueueState,
      recentTasks: navRecentTasks,
    },
    mvMetadata,
  };
}

function getMvRefreshState(): MvRefreshState {
  if (!globalForMvRefresh.__mvRefreshState) {
    globalForMvRefresh.__mvRefreshState = {
      timer: null,
      inFlight: null,
      pendingAfterInFlight: false,
    };
  }
  return globalForMvRefresh.__mvRefreshState;
}

async function refreshSingleMvAndTrack(
  viewName: string,
  triggerSource: string
): Promise<void> {
  clearPendingMvReads(viewName);
  const schemaIdent = sql.identifier(DB_SCHEMA);
  const viewIdent = sql.identifier(viewName);
  const t0 = performance.now();
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL statement_timeout = '120s'`);
      await tx.execute(
        sql`REFRESH MATERIALIZED VIEW CONCURRENTLY ${schemaIdent}.${viewIdent}`
      );
    });
    clearPendingMvReads(viewName);
    const countRes = await db.execute<{ cnt: number }>(
      sql`SELECT count(*)::integer AS cnt FROM ${schemaIdent}.${viewIdent}`
    );
    const rowCount = Number(countRes.rows[0]?.cnt ?? 0);
    const durationMs = Math.max(1, Math.round(performance.now() - t0));

    await db.execute(
      sql`INSERT INTO ${schemaIdent}.mv_refresh_metadata (
          view_name, last_refreshed_at, last_duration_ms, row_count, trigger_source, status, error_message
        ) VALUES (
          ${viewName}, now(), ${durationMs}, ${rowCount}, ${triggerSource}, 'success', NULL
        )
        ON CONFLICT (view_name) DO UPDATE SET
          last_refreshed_at = EXCLUDED.last_refreshed_at,
          last_duration_ms = EXCLUDED.last_duration_ms,
          row_count = EXCLUDED.row_count,
          trigger_source = EXCLUDED.trigger_source,
          status = 'success',
          error_message = NULL`
    );
    clearMvMetadataCache();
  } catch (err: unknown) {
    const durationMs = Math.max(1, Math.round(performance.now() - t0));
    const msg = err instanceof Error ? err.message : "Refresh failed";
    try {
      await db.execute(
        sql`INSERT INTO ${schemaIdent}.mv_refresh_metadata (
            view_name, last_refreshed_at, last_duration_ms, row_count, trigger_source, status, error_message
          ) VALUES (
            ${viewName}, now(), ${durationMs}, 0, ${triggerSource}, 'error', ${msg}
          )
          ON CONFLICT (view_name) DO UPDATE SET
            last_refreshed_at = EXCLUDED.last_refreshed_at,
            last_duration_ms = EXCLUDED.last_duration_ms,
            trigger_source = EXCLUDED.trigger_source,
            status = 'error',
            error_message = EXCLUDED.error_message`
      );
      clearMvMetadataCache();
    } catch {
      // Metadata table may not exist in fresh environments; safe to ignore
    }
  }
}

/**
 * Awaited, dependency-ordered concurrent refresh for only the MVs
 * affected by the given upload/sync scope, recording per-view timings.
 */
async function refreshMaterializedViewsForScope(
  scope: MvRefreshScope,
  triggerSource: string = scope
): Promise<void> {
  const tiers = SCOPE_TIERS[scope] || SCOPE_TIERS.full;
  for (const tier of tiers) {
    await Promise.allSettled(
      tier.map((viewName) => refreshSingleMvAndTrack(viewName, triggerSource))
    );
  }
  clearAthCache();
}

async function refreshAllMaterializedViewsNow(): Promise<void> {
  const state = getMvRefreshState();

  if (state.inFlight) {
    state.pendingAfterInFlight = true;
    return state.inFlight;
  }

  const runRefresh = async (): Promise<void> => {
    try {
      await refreshMaterializedViewsForScope("nav_sync", "nav_sync_debounced");
    } finally {
      state.inFlight = null;
      if (state.pendingAfterInFlight) {
        state.pendingAfterInFlight = false;
        void refreshAllMaterializedViewsNow();
      }
    }
  };

  state.inFlight = runRefresh();
  return state.inFlight;
}

/**
 * Schedules a debounced background refresh (3s) for NAV-dependent materialized views.
 * Multiple NAV syncs within the debounce window coalesce into a single refresh.
 */
export function scheduleMvRefresh(): void {
  const state = getMvRefreshState();
  if (state.timer) {
    clearTimeout(state.timer);
  }
  state.timer = setTimeout(() => {
    state.timer = null;
    void refreshAllMaterializedViewsNow();
  }, MV_REFRESH_DEBOUNCE_MS);
}
