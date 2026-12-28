import { beforeEach, expect, mock, test } from "bun:test";
import { clearAllGlobalCaches } from "@/lib/cacheRegistry";

let query = Promise.withResolvers<{ rows: { memberId: number }[] }>();
const execute = mock(() => query.promise);
mock.module("@/db/db", () => ({ db: { execute } }));
const {
  clearPendingMvReads,
  getPortfolioSummaryFromMv,
  getRollingSeriesFromMv,
  getRollingSummaryFromMv,
} = await import("@/lib/mvMetricsService");

beforeEach(() => {
  clearAllGlobalCaches();
  execute.mockClear();
  query = Promise.withResolvers();
});

test("shares matching summaries and keeps source and report keys separate", async () => {
  const first = getPortfolioSummaryFromMv("mf", 1);
  const shared = getPortfolioSummaryFromMv("mf", 1);
  const otherReport = getPortfolioSummaryFromMv("mf", 2);
  const otherSource = getPortfolioSummaryFromMv("zerodha", 1);
  await Promise.resolve();
  expect(execute).toHaveBeenCalledTimes(3);
  query.resolve({ rows: [{ memberId: 1 }] });
  const [a, b] = await Promise.all([first, shared, otherReport, otherSource]);
  expect(a).toEqual(b);
  expect(a).not.toBe(b);
  expect(a[0]).not.toBe(b[0]);
  await getPortfolioSummaryFromMv("mf", 1);
  expect(execute).toHaveBeenCalledTimes(4);
});

test("refresh invalidation stops new requests joining an older read", async () => {
  const first = getPortfolioSummaryFromMv("mf", 1);
  await Promise.resolve();
  clearPendingMvReads("mv_all_portfolio_summary");
  const second = getPortfolioSummaryFromMv("mf", 1);
  await Promise.resolve();
  expect(execute).toHaveBeenCalledTimes(2);
  query.resolve({ rows: [{ memberId: 1 }] });
  await Promise.all([first, second]);
});

test("shares each rolling query by source and benchmark", async () => {
  const requests = [
    getRollingSeriesFromMv("benchmark", "A"),
    getRollingSeriesFromMv("benchmark", "A"),
    getRollingSummaryFromMv("benchmark", "A"),
    getRollingSummaryFromMv("benchmark", "A"),
    getRollingSeriesFromMv("mf", "A"),
    getRollingSeriesFromMv("benchmark", "B"),
  ];
  await Promise.resolve();
  expect(execute).toHaveBeenCalledTimes(4);
  query.resolve({ rows: [{ memberId: 1 }] });
  await Promise.all(requests);
});

test("query failure retains fallback and allows a new query", async () => {
  const result = getPortfolioSummaryFromMv("mf", 1);
  await Promise.resolve();
  query.reject(new Error("database unavailable"));
  expect(await result).toEqual([]);
  query = Promise.withResolvers();
  const retry = getPortfolioSummaryFromMv("mf", 1);
  await Promise.resolve();
  expect(execute).toHaveBeenCalledTimes(2);
  query.resolve({ rows: [{ memberId: 2 }] });
  expect((await retry)[0]?.memberId).toBe(2);
});
