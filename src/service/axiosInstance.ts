import axios from "axios";
import type { ApiResponse, ApiClientOptions, CacheEntry } from "@/types/api";

const API_BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "";
const DEFAULT_TIMEOUT_MS = 30000;
const CLIENT_API_CACHE_TTL_MS = 30000; // 30 seconds for instant tab switching

const clientApiCache = new Map<string, CacheEntry<unknown>>();
const inFlightApiRequests = new Map<string, Promise<ApiResponse<unknown>>>();

export function clearClientApiCache(): void {
  clientApiCache.clear();
  inFlightApiRequests.clear();
}

if (typeof window !== "undefined") {
  window.addEventListener("portfolio-data-updated", () => {
    clearClientApiCache();
  });
}

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: DEFAULT_TIMEOUT_MS,
  headers: {
    "Content-Type": "application/json",
  },
});

/**
 * Universal Typed API Client
 * Centralized fetch handler that supports relative Next.js API route paths
 * or external backend endpoints configured via NEXT_PUBLIC_BACKEND_URL.
 */
export async function apiClient<T>(
  endpoint: string,
  options?: ApiClientOptions
): Promise<ApiResponse<T>> {
  const defaultTimeout =
    typeof axiosInstance.defaults.timeout === "number"
      ? axiosInstance.defaults.timeout
      : DEFAULT_TIMEOUT_MS;

  const { timeoutMs = defaultTimeout, params, ...fetchOptions } = options || {};

  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;

  let query = "";
  if (params) {
    const sp = new URLSearchParams();
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null) {
        sp.set(key, String(val));
      }
    }
    const qStr = sp.toString();
    if (qStr) {
      query = (cleanEndpoint.includes("?") ? "&" : "?") + qStr;
    }
  }

  const url = `${API_BASE_URL}${cleanEndpoint}${query}`;
  const isGet =
    !fetchOptions.method || fetchOptions.method.toUpperCase() === "GET";

  if (isGet && !options?.skipCache) {
    const cached = clientApiCache.get(url);
    if (cached && Date.now() - cached.timestamp < CLIENT_API_CACHE_TTL_MS) {
      return cached.data as ApiResponse<T>;
    }
    const inFlight = inFlightApiRequests.get(url);
    if (inFlight) {
      return inFlight as Promise<ApiResponse<T>>;
    }
  } else if (!isGet) {
    clearClientApiCache();
  }

  const fetchPromise = (async (): Promise<ApiResponse<T>> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const callerSignal = fetchOptions.signal;
    if (callerSignal) {
      if (callerSignal.aborted) {
        controller.abort(callerSignal.reason);
      } else {
        callerSignal.addEventListener("abort", () => {
          controller.abort(callerSignal.reason);
        });
      }
    }

    try {
      const isFormData =
        typeof FormData !== "undefined" &&
        fetchOptions.body instanceof FormData;

      const headers = new Headers(fetchOptions.headers);

      if (isFormData) {
        // CRITICAL: When sending FormData, NEVER set Content-Type header.
        // The browser / runtime must automatically generate multipart/form-data with the boundary string.
        headers.delete("Content-Type");
        headers.delete("content-type");
      } else if (!headers.has("Content-Type") && !headers.has("content-type")) {
        headers.set("Content-Type", "application/json");
      }

      const res = await fetch(url, {
        ...fetchOptions,
        signal: controller.signal,
        headers,
      });

      clearTimeout(timeoutId);

      const json = (await res
        .json()
        .catch(() => null)) as ApiResponse<T> | null;

      if (!res.ok) {
        return {
          success: false,
          error: json?.error || `HTTP error ${res.status}: ${res.statusText}`,
        };
      }

      let responsePayload: ApiResponse<T>;
      if (json && typeof json === "object" && "success" in json) {
        responsePayload = json;
      } else {
        responsePayload = {
          success: true,
          data: json as unknown as T,
          meta: { timestamp: Date.now() },
        };
      }

      if (isGet && responsePayload.success) {
        clientApiCache.set(url, {
          data: responsePayload as ApiResponse<unknown>,
          timestamp: Date.now(),
        });
      }

      return responsePayload;
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      const isAbort =
        err instanceof Error &&
        (err.name === "AbortError" || err.message.includes("abort"));

      const message = isAbort
        ? callerSignal?.aborted
          ? "Request cancelled"
          : "Request timed out"
        : err instanceof Error
          ? err.message
          : String(err);

      return {
        success: false,
        error: message,
      };
    } finally {
      inFlightApiRequests.delete(url);
    }
  })();

  if (isGet && !options?.skipCache) {
    inFlightApiRequests.set(url, fetchPromise as Promise<ApiResponse<unknown>>);
  }

  return fetchPromise;
}
