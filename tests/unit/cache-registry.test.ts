import { describe, expect, test } from "bun:test";
import {
  clearAllGlobalCaches,
  getGlobalCache,
  sharePendingRead,
} from "@/lib/cacheRegistry";

describe("shared pending reads", () => {
  test("shares overlapping reads and retries after completion or failure", async () => {
    const cache = new Map<string, Promise<number>>();
    const first = Promise.withResolvers<number>();
    let reads = 0;
    const read = () => {
      reads += 1;
      return first.promise;
    };
    const a = sharePendingRead(cache, "same", read);
    const b = sharePendingRead(cache, "same", read);
    expect(a).toBe(b);
    await Promise.resolve();
    expect(reads).toBe(1);
    first.resolve(42);
    expect(await a).toBe(42);
    expect(cache.size).toBe(0);
    await expect(
      sharePendingRead(cache, "same", () => Promise.reject(new Error("failed")))
    ).rejects.toThrow("failed");
    expect(cache.size).toBe(0);
    expect(
      await sharePendingRead(cache, "same", () => Promise.resolve(7))
    ).toBe(7);
  });

  test("old reads cannot remove a replacement after invalidation", async () => {
    const cache = new Map<string, Promise<number>>();
    const first = Promise.withResolvers<number>();
    const second = Promise.withResolvers<number>();
    const oldRead = sharePendingRead(cache, "key", () => first.promise);
    cache.clear();
    const newRead = sharePendingRead(cache, "key", () => second.promise);
    first.resolve(1);
    expect(await oldRead).toBe(1);
    expect(cache.get("key")).toBe(newRead);
    second.resolve(2);
    expect(await newRead).toBe(2);
    expect(cache.size).toBe(0);
  });
});

describe("bounded process cache", () => {
  test("reads retain hot entries when capacity is exceeded", () => {
    const cache = getGlobalCache<string, number>("test:lru-read", 2);
    cache.clear();
    cache.set("hot", 1).set("cold", 2);
    expect(cache.get("hot")).toBe(1);
    cache.set("next", 3);
    expect(cache.has("cold")).toBe(false);
    expect([...cache.keys()]).toEqual(["hot", "next"]);
  });

  test("updates, missing keys, and undefined values preserve capacity", () => {
    const cache = getGlobalCache<string, number | undefined>(
      "test:lru-values",
      2
    );
    cache.clear();
    cache.set("undefined", undefined).set("old", 1);
    expect(cache.get("missing")).toBeUndefined();
    expect(cache.size).toBe(2);
    expect(cache.get("undefined")).toBeUndefined();
    cache.set("next", 2);
    expect(cache.has("undefined")).toBe(true);
    expect(cache.has("old")).toBe(false);
    cache.set("undefined", 3);
    expect([...cache.keys()]).toEqual(["next", "undefined"]);
  });

  test("named cache reuse and global invalidation preserve cache references", () => {
    const cache = getGlobalCache<string, number>("test:lru-clear", 2);
    cache.set("value", 1);
    expect(getGlobalCache("test:lru-clear")).toBe(cache);
    clearAllGlobalCaches();
    expect(cache.size).toBe(0);
  });
});
