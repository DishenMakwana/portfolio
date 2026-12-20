export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  meta?: {
    timestamp: number;
    cached?: boolean;
    count?: number;
  };
}

export interface WatchlistPinPayload {
  schemeCode: string;
  isPinned: boolean;
}

export interface RateLimitRecord {
  timestamps: number[];
}

export interface ApiClientOptions extends RequestInit {
  timeoutMs?: number;
  params?: Record<string, string | number | boolean | undefined>;
  skipCache?: boolean;
}

export interface ApiHandlerOptions {
  cacheControl?: string | false;
}

export interface CacheEntry<T> {
  data: ApiResponse<T>;
  timestamp: number;
}

export type HandlerResult<T> =
  | T
  | { success: true; data: T; meta?: Record<string, unknown> }
  | { success: false; error?: string; message?: string; status?: number };
