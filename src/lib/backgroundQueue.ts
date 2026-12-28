import fastq from "fastq";
import {
  completeQueueExecutionLog,
  insertQueueExecutionLog,
} from "@/lib/queueExecutionLogService";
import type {
  BackgroundNavTask,
  GlobalWithBackgroundNavQueue,
} from "@/types/backgroundQueue";
import type {
  NavQueueStatusSnapshot,
  QueueJobHistoryEntry,
} from "@/types/queueMonitor";

const SPACING_MS = 300;
const MAX_RECENT_TASKS = 30;

class BackgroundNavQueue {
  private queue: fastq.queueAsPromised<BackgroundNavTask>;
  private activeOrQueuedKeys = new Set<string>();
  private enqueuedTimestamps = new Map<string, string>();
  private activeKey: string | null = null;
  private recentTasks: QueueJobHistoryEntry[] = [];
  private seqCounter = 0;

  constructor() {
    this.queue = fastq.promise(this.worker.bind(this), 1);
  }

  private recordTask(entry: QueueJobHistoryEntry): void {
    this.recentTasks.unshift(entry);
    if (this.recentTasks.length > MAX_RECENT_TASKS) {
      this.recentTasks.length = MAX_RECENT_TASKS;
    }
  }

  private async worker(task: BackgroundNavTask): Promise<void> {
    const startedMs = performance.now();
    const startedAt = new Date().toISOString();
    const enqueuedAt = this.enqueuedTimestamps.get(task.key) ?? startedAt;
    const jobId = `nav-${++this.seqCounter}`;
    this.activeKey = task.key;

    const entry: QueueJobHistoryEntry = {
      id: jobId,
      name: task.key,
      triggerSource: "background_nav_queue",
      status: "running",
      enqueuedAt,
      startedAt,
      finishedAt: null,
      durationMs: null,
      error: null,
    };
    this.recordTask(entry);
    const dbLogPromise = insertQueueExecutionLog({
      queueType: "nav",
      jobName: task.key,
      triggerSource: "background_nav_queue",
      enqueuedAt,
      startedAt,
    });

    try {
      await task.fn();
      entry.status = "success";
    } catch (err: unknown) {
      entry.status = "error";
      entry.error = err instanceof Error ? err.message : "Task failed";
      console.error(
        `[BackgroundNavQueue] Error executing task for ${task.key}:`,
        err
      );
    } finally {
      entry.finishedAt = new Date().toISOString();
      entry.durationMs = Math.max(1, Math.round(performance.now() - startedMs));
      const logId = await dbLogPromise;
      await completeQueueExecutionLog(logId, {
        status: entry.status === "error" ? "error" : "success",
        finishedAt: entry.finishedAt,
        durationMs: entry.durationMs,
        error: entry.error,
      });
      this.activeKey = null;
      this.enqueuedTimestamps.delete(task.key);
      await new Promise<void>((resolve) => {
        setTimeout(resolve, SPACING_MS);
      });
      this.activeOrQueuedKeys.delete(task.key);
    }
  }

  public enqueue(
    key: string,
    fn: () => Promise<void>,
    isPriority = false
  ): boolean {
    if (this.activeOrQueuedKeys.has(key)) {
      return false;
    }
    this.activeOrQueuedKeys.add(key);
    this.enqueuedTimestamps.set(key, new Date().toISOString());
    const task: BackgroundNavTask = { key, fn };
    if (isPriority) {
      void this.queue.unshift(task);
    } else {
      void this.queue.push(task);
    }
    return true;
  }

  public isQueued(key: string): boolean {
    return this.activeOrQueuedKeys.has(key);
  }

  public get size(): number {
    return this.queue.length();
  }

  public get isIdle(): boolean {
    return this.queue.idle();
  }

  public getStatus(): NavQueueStatusSnapshot {
    const queuedKeys = Array.from(this.activeOrQueuedKeys).filter(
      (k) => k !== this.activeKey
    );
    return {
      isIdle: this.queue.idle() && this.activeKey === null,
      activeKey: this.activeKey,
      pendingCount: this.queue.length(),
      queuedKeys,
      recentTasks: [...this.recentTasks],
    };
  }
}

const globalObj =
  globalThis as unknown as GlobalWithBackgroundNavQueue<BackgroundNavQueue>;

const existingQueue = globalObj.__backgroundNavQueue;

export const backgroundNavQueue =
  existingQueue && typeof existingQueue.getStatus === "function"
    ? existingQueue
    : (globalObj.__backgroundNavQueue = new BackgroundNavQueue());
