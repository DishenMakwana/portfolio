import { NextResponse } from "next/server";
import type {
  ApiResponse,
  ApiHandlerOptions,
  HandlerResult,
} from "@/types/api";

/**
 * Custom API Error allowing route logic to specify HTTP status codes
 */
export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly headers?: Record<string, string>
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function formatResponse<T>(
  result: HandlerResult<T>,
  options?: ApiHandlerOptions
): NextResponse<ApiResponse<T>> {
  // Handle explicit failure objects ({ success: false, error: "..." })
  if (
    result &&
    typeof result === "object" &&
    "success" in result &&
    result.success === false
  ) {
    const errObj = result as {
      success: false;
      error?: string;
      message?: string;
      status?: number;
    };
    return NextResponse.json(
      {
        success: false,
        error: errObj.error || errObj.message || "Operation failed",
      },
      { status: errObj.status || 400 }
    );
  }

  // Handle pre-wrapped success envelopes ({ success: true, data: T })
  if (
    result &&
    typeof result === "object" &&
    "success" in result &&
    result.success === true &&
    "data" in result
  ) {
    const successObj = result as {
      success: true;
      data: T;
      meta?: Record<string, unknown>;
    };
    const headers: Record<string, string> = {};
    if (options?.cacheControl !== false) {
      headers["Cache-Control"] =
        typeof options?.cacheControl === "string"
          ? options.cacheControl
          : "private, no-cache, no-store, must-revalidate";
    }
    return NextResponse.json(
      {
        success: true,
        data: successObj.data,
        meta: { timestamp: Date.now(), ...(successObj.meta || {}) },
      },
      { status: 200, headers }
    );
  }

  // Default: Result is raw payload T
  const headers: Record<string, string> = {};
  if (options?.cacheControl !== false) {
    headers["Cache-Control"] =
      typeof options?.cacheControl === "string"
        ? options.cacheControl
        : "private, no-cache, no-store, must-revalidate";
  }

  return NextResponse.json(
    {
      success: true,
      data: result as T,
      meta: { timestamp: Date.now() },
    },
    { status: 200, headers }
  );
}

function formatError<T>(err: unknown): NextResponse<ApiResponse<T>> {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: err.statusCode, headers: err.headers }
    );
  }
  const message = err instanceof Error ? err.message : String(err);
  return NextResponse.json({ success: false, error: message }, { status: 500 });
}

/**
 * Universal Route Handler Factory for static endpoints
 */
export function createApiHandler<T>(
  handler: (request: Request) => Promise<HandlerResult<T>>,
  options?: ApiHandlerOptions
) {
  return async (request: Request): Promise<NextResponse<ApiResponse<T>>> => {
    try {
      const result = await handler(request);
      return formatResponse<T>(result, options);
    } catch (err: unknown) {
      return formatError<T>(err);
    }
  };
}

/**
 * Universal Route Handler Factory for dynamic routes with route params
 */
export function createDynamicApiHandler<T, P>(
  handler: (
    request: Request,
    context: { params: P }
  ) => Promise<HandlerResult<T>>,
  options?: ApiHandlerOptions
) {
  return async (
    request: Request,
    context: { params: P }
  ): Promise<NextResponse<ApiResponse<T>>> => {
    try {
      const result = await handler(request, context);
      return formatResponse<T>(result, options);
    } catch (err: unknown) {
      return formatError<T>(err);
    }
  };
}
