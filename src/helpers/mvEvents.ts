import type { MvRefreshScope } from "@/types/overview";

/**
 * Notifies the global MvRefreshBanner client component to begin polling
 * /api/mv-refresh-status immediately after a statement upload or mapping mutation succeeds.
 */
export function notifyMvRefreshStarted(scope?: MvRefreshScope): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<{ scope?: MvRefreshScope }>("mv-refresh-started", {
        detail: { scope },
      })
    );
  }
}
