"use client";

import { useEffect, useRef, useState } from "react";
import { ResponsiveContainer } from "recharts";
import type { SafeResponsiveContainerProps } from "@/types/charts";

/**
 * Wraps Recharts ResponsiveContainer and defers mounting until the host
 * element has non-zero layout dimensions, preventing `width(0) and height(0)`
 * console warnings during SSR, hidden tabs, or Next.js offscreen rendering.
 */
export default function SafeResponsiveContainer({
  children,
  width = "100%",
  height = "100%",
  minWidth = 0,
  minHeight,
  className = "",
}: SafeResponsiveContainerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [hasSize, setHasSize] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const updateSize = (w: number, h: number) => {
      const next = w > 0 && h > 0;
      setHasSize((prev) => (prev === next ? prev : next));
    };

    const rect = el.getBoundingClientRect();
    updateSize(rect.width, rect.height);

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      updateSize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={hostRef}
      className={`w-full min-w-0 ${height === "100%" ? "h-full" : ""} ${className}`.trim()}
      style={typeof height === "number" ? { height } : undefined}
    >
      {hasSize && (
        <ResponsiveContainer
          width={width}
          height={height}
          minWidth={minWidth}
          minHeight={minHeight}
        >
          {children}
        </ResponsiveContainer>
      )}
    </div>
  );
}
