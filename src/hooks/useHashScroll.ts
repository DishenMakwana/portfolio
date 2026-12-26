"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const HASH_SCROLL_TIMEOUT_MS = 4000;
const HIGHLIGHT_DURATION_MS = 1600;

function scrollAndHighlight(element: HTMLElement): void {
  element.scrollIntoView({ behavior: "smooth", block: "start" });
  element.setAttribute("data-anchor-highlight", "true");
  window.setTimeout(() => {
    element.removeAttribute("data-anchor-highlight");
  }, HIGHLIGHT_DURATION_MS);
}

/**
 * Scrolls to the element matching `window.location.hash` on mount,
 * route changes, and `hashchange` events. Retries with a bounded
 * MutationObserver for lazy-loaded tabs and client-fetched sections.
 */
export function useHashScroll(): void {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();

  useEffect(() => {
    let observer: MutationObserver | null = null;
    let timeoutId: number | null = null;

    const cleanup = (): void => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const resolveHash = (): void => {
      cleanup();
      const rawHash = window.location.hash;
      if (!rawHash || rawHash.length < 2) return;

      const targetId = decodeURIComponent(rawHash.slice(1));
      const existing = document.getElementById(targetId);
      if (existing) {
        window.requestAnimationFrame(() => scrollAndHighlight(existing));
        return;
      }

      observer = new MutationObserver(() => {
        const el = document.getElementById(targetId);
        if (el) {
          cleanup();
          window.requestAnimationFrame(() => scrollAndHighlight(el));
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });

      timeoutId = window.setTimeout(cleanup, HASH_SCROLL_TIMEOUT_MS);
    };

    resolveHash();
    window.addEventListener("hashchange", resolveHash);

    return () => {
      cleanup();
      window.removeEventListener("hashchange", resolveHash);
    };
  }, [pathname, searchKey]);
}
