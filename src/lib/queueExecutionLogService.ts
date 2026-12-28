import { desc, eq } from "drizzle-orm";
import { db } from "@/db/db";
import { queueExecutionLogs } from "@/db/schema";
import type {
  CompleteQueueExecutionLogParams,
  InsertQueueExecutionLogParams,
  QueueJobHistoryEntry,
  QueueJobStatus,
  QueueType,
} from "@/types/queueMonitor";

/**
 * Inserts a new queue execution record with status "running" and returns its DB row id.
 */
export async function insertQueueExecutionLog(
  params: InsertQueueExecutionLogParams
): Promise<number | null> {
  try {
    const [inserted] = await db
      .insert(queueExecutionLogs)
      .values({
        queueType: params.queueType,
        jobName: params.jobName,
        triggerSource: params.triggerSource,
        status: "running",
        enqueuedAt: new Date(params.enqueuedAt),
        startedAt: new Date(params.startedAt),
      })
      .returning({ id: queueExecutionLogs.id });
    return inserted?.id ?? null;
  } catch (err: unknown) {
    console.error("[QueueExecutionLog] Failed to insert log:", err);
    return null;
  }
}

/**
 * Updates an existing queue execution record upon completion or failure.
 */
export async function completeQueueExecutionLog(
  logId: number | null,
  params: CompleteQueueExecutionLogParams
): Promise<void> {
  if (!logId) return;
  try {
    await db
      .update(queueExecutionLogs)
      .set({
        status: params.status,
        finishedAt: new Date(params.finishedAt),
        durationMs: params.durationMs,
        error: params.error,
      })
      .where(eq(queueExecutionLogs.id, logId));
  } catch (err: unknown) {
    console.error("[QueueExecutionLog] Failed to update log:", err);
  }
}

/**
 * Fetches the last N execution records (optionally filtered by queueType) from PostgreSQL.
 */
export async function getRecentQueueExecutionLogs(
  queueType?: QueueType,
  limit: number = 10
): Promise<QueueJobHistoryEntry[]> {
  try {
    const baseQuery = db
      .select({
        id: queueExecutionLogs.id,
        queueType: queueExecutionLogs.queueType,
        jobName: queueExecutionLogs.jobName,
        triggerSource: queueExecutionLogs.triggerSource,
        status: queueExecutionLogs.status,
        enqueuedAt: queueExecutionLogs.enqueuedAt,
        startedAt: queueExecutionLogs.startedAt,
        finishedAt: queueExecutionLogs.finishedAt,
        durationMs: queueExecutionLogs.durationMs,
        error: queueExecutionLogs.error,
      })
      .from(queueExecutionLogs);

    const rows = await (
      queueType
        ? baseQuery.where(eq(queueExecutionLogs.queueType, queueType))
        : baseQuery
    )
      .orderBy(desc(queueExecutionLogs.enqueuedAt), desc(queueExecutionLogs.id))
      .limit(limit);

    return rows.map((row) => ({
      id: `${row.queueType}-db-${row.id}`,
      name: row.jobName,
      triggerSource: row.triggerSource,
      status: (row.status as QueueJobStatus) || "success",
      enqueuedAt: row.enqueuedAt.toISOString(),
      startedAt: row.startedAt ? row.startedAt.toISOString() : null,
      finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
      durationMs: row.durationMs ?? null,
      error: row.error ?? null,
    }));
  } catch (err: unknown) {
    console.error("[QueueExecutionLog] Failed to fetch recent logs:", err);
    return [];
  }
}
