"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type {
  SearchHookOptions,
  SearchHookResult,
  ClientCacheEntry,
} from "@/types/search";

const DEFAULT_DEBOUNCE_MS = 500;
const DEFAULT_MIN_LENGTH = 3;
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_CLIENT_CACHE_SIZE = 60;

/**
 * Production-ready reusable search hook for external APIs
 * Provides debouncing, end-to-end request cancellation via AbortSignal,
 * client-side LRU caching, and 429 rate-limit tracking.
 */
export function useExternalApiSearch<T>({
  debounceMs = DEFAULT_DEBOUNCE_MS,
  minLength = DEFAULT_MIN_LENGTH,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  initialQuery = "",
  fetcher,
  onSuccess,
  onError,
}: SearchHookOptions<T>): SearchHookResult<T> {
  const [query, setQueryState] = useState(initialQuery);
  const [results, setResults] = useState<T[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(
    null
  );

  // Client-side cache per hook instance
  const cacheRef = useRef<Map<string, ClientCacheEntry<T>>>(new Map());
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSearchIdRef = useRef<number>(0);

  // Maintain latest fetcher and callbacks via refs to prevent unnecessary re-effects
  const fetcherRef = useRef(fetcher);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    fetcherRef.current = fetcher;
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  });

  const clearSearch = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setQueryState("");
    setResults([]);
    setIsSearching(false);
    setError(null);
    setIsRateLimited(false);
    setRetryAfterSeconds(null);
  }, []);

  const setQuery = useCallback((newQuery: string) => {
    setQueryState(newQuery);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    const normalizedKey = trimmed.toLowerCase();

    // 1. Clear state if query doesn't meet minimum length
    if (!trimmed || trimmed.length < minLength) {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setResults([]);
      setIsSearching(false);
      setError(null);
      setIsRateLimited(false);
      setRetryAfterSeconds(null);
      return;
    }

    // 2. Check local client cache for instant (0ms) response
    const cached = cacheRef.current.get(normalizedKey);
    if (cached && Date.now() - cached.timestamp < cacheTtlMs) {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setResults(cached.data);
      setIsSearching(false);
      setError(null);
      onSuccessRef.current?.(cached.data);
      return;
    }

    // 3. Debounce the search request
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(async () => {
      // Abort any currently in-flight request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const searchId = ++activeSearchIdRef.current;

      setIsSearching(true);
      setError(null);
      setIsRateLimited(false);
      setRetryAfterSeconds(null);

      try {
        const data = await fetcherRef.current(trimmed, controller.signal);

        // Guard against stale or aborted requests
        if (
          controller.signal.aborted ||
          searchId !== activeSearchIdRef.current
        ) {
          return;
        }

        // Cache the result in local LRU store
        if (cacheRef.current.size >= MAX_CLIENT_CACHE_SIZE) {
          const oldestKey = cacheRef.current.keys().next().value;
          if (oldestKey) cacheRef.current.delete(oldestKey);
        }
        cacheRef.current.set(normalizedKey, {
          data,
          timestamp: Date.now(),
        });

        setResults(data);
        setIsSearching(false);
        onSuccessRef.current?.(data);
      } catch (err: unknown) {
        if (
          controller.signal.aborted ||
          searchId !== activeSearchIdRef.current
        ) {
          return;
        }

        const isAbort =
          err instanceof Error &&
          (err.name === "AbortError" ||
            err.message.includes("abort") ||
            err.message.includes("cancelled"));

        if (isAbort) return;

        const errMessage = err instanceof Error ? err.message : String(err);
        const rateLimitMatch =
          errMessage.includes("429") ||
          errMessage.toLowerCase().includes("rate limit") ||
          errMessage.toLowerCase().includes("wait");

        if (rateLimitMatch) {
          setIsRateLimited(true);
          const secondsMatch = errMessage.match(/(\d+)\s*s/);
          setRetryAfterSeconds(
            secondsMatch ? parseInt(secondsMatch[1], 10) : 30
          );
        }

        setError(errMessage);
        setIsSearching(false);
        onErrorRef.current?.(errMessage);
      }
    }, debounceMs);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query, minLength, debounceMs, cacheTtlMs]);

  // Clean up on component unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  return {
    query,
    setQuery,
    results,
    isSearching,
    error,
    isRateLimited,
    retryAfterSeconds,
    clearSearch,
  };
}
