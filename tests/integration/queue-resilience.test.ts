import { afterAll, describe, expect, mock, spyOn, test } from "bun:test";
import { backgroundNavQueue } from "@/lib/backgroundQueue";
import {
  insertQueueExecutionLog,
  completeQueueExecutionLog,
} from "@/lib/queueExecutionLogService";

const logFailure = new Error("Synthetic log database failure");
const consoleError = spyOn(console, "error").mockImplementation(() => {});
mock.module("@/db/db", () => ({
  db: {
    insert: () => {
      throw logFailure;
    },
    update: () => {
      throw logFailure;
    },
  },
}));
afterAll(() => consoleError.mockRestore());

describe("QUEUE-02 telemetry failure and worker survival", () => {
  test("logging failure is contained by the real logging service", async () => {
    const log = await insertQueueExecutionLog({
      queueType: "nav",
      jobName: "synthetic",
      triggerSource: "test",
      enqueuedAt: "2026-01-01T00:00:00Z",
      startedAt: "2026-01-01T00:00:00Z",
    });
    expect(log).toBeNull();
    await expect(
      completeQueueExecutionLog(1, {
        status: "success",
        finishedAt: "2026-01-01T00:00:01Z",
        durationMs: 1,
        error: null,
      })
    ).resolves.toBeUndefined();
  });
  test("deduplicates an active job and executes the next job after a task fails", async () => {
    let release: () => void = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    let secondStarted: () => void = () => {};
    const second = new Promise<void>((resolve) => {
      secondStarted = resolve;
    });
    expect(
      backgroundNavQueue.enqueue("synthetic-first", async () => {
        await hold;
        throw new Error("Synthetic task failure");
      })
    ).toBe(true);
    expect(backgroundNavQueue.enqueue("synthetic-first", async () => {})).toBe(
      false
    );
    expect(
      backgroundNavQueue.enqueue("synthetic-second", async () => {
        secondStarted();
      })
    ).toBe(true);
    release();
    await second;
    expect(backgroundNavQueue.isQueued("synthetic-first")).toBe(false);
    const history = backgroundNavQueue.getStatus().recentTasks;
    expect(
      history.find((task) => task.name === "synthetic-first")
    ).toMatchObject({ status: "error", error: "Synthetic task failure" });
    expect(
      history.find((task) => task.name === "synthetic-second")
    ).toBeDefined();
  });
});
