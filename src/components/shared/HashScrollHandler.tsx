"use client";

import { useHashScroll } from "@/hooks/useHashScroll";

/**
 * Mounts global URL hash scrolling across all routes and lazy tabs.
 */
export default function HashScrollHandler() {
  useHashScroll();
  return null;
}
