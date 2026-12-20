import type { ServerSearchCacheEntry } from "@/types/search";

const DEFAULT_SEARCH_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_SEARCH_CACHE_SIZE = 250;

const searchCache = new Map<string, ServerSearchCacheEntry<unknown>>();
const inFlightSearchRequests = new Map<string, Promise<unknown>>();

export function getNormalizedSearchKey(
  provider: string,
  query: string
): string {
  return `${provider}:${query.trim().toLowerCase()}`;
}

export function getCachedSearchResults<T>(key: string): T | null {
  const entry = searchCache.get(key);
  if (!entry) return null;

  if (Date.now() - entry.timestamp > DEFAULT_SEARCH_CACHE_TTL_MS) {
    searchCache.delete(key);
    return null;
  }

  // Refresh LRU position by re-inserting
  searchCache.delete(key);
  searchCache.set(key, entry);

  return entry.data as T;
}

export function setCachedSearchResults<T>(
  key: string,
  data: T,
  ttlMs: number = DEFAULT_SEARCH_CACHE_TTL_MS
): void {
  // Enforce bounded size (LRU eviction of oldest key)
  if (searchCache.size >= MAX_SEARCH_CACHE_SIZE) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }

  searchCache.set(key, {
    data,
    timestamp: Date.now() - (DEFAULT_SEARCH_CACHE_TTL_MS - ttlMs),
  });
}

export function getInFlightSearch<T>(key: string): Promise<T> | undefined {
  return inFlightSearchRequests.get(key) as Promise<T> | undefined;
}

export function setInFlightSearch<T>(key: string, promise: Promise<T>): void {
  inFlightSearchRequests.set(key, promise);
}

export function clearInFlightSearch(key: string): void {
  inFlightSearchRequests.delete(key);
}

export function clearSearchCache(): void {
  searchCache.clear();
  inFlightSearchRequests.clear();
}
