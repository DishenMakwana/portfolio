export interface SearchHookOptions<T> {
  debounceMs?: number;
  minLength?: number;
  cacheTtlMs?: number;
  initialQuery?: string;
  fetcher: (query: string, signal?: AbortSignal) => Promise<T[]>;
  onSuccess?: (data: T[]) => void;
  onError?: (error: string) => void;
}

export interface SearchHookResult<T> {
  query: string;
  setQuery: (q: string) => void;
  results: T[];
  isSearching: boolean;
  error: string | null;
  isRateLimited: boolean;
  retryAfterSeconds: number | null;
  clearSearch: () => void;
}

export interface ServerSearchCacheEntry<T> {
  data: T;
  timestamp: number;
}

export interface ClientCacheEntry<T> {
  data: T[];
  timestamp: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
}
