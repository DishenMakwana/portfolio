/**
 * Styling helpers for zero-inline-CSS compliance.
 * Maps dynamic numerical values to pre-compiled CSS classes or data attributes.
 */

const SECTOR_BG_CLASSES: readonly string[] = [
  "bg-emerald-500",
  "bg-blue-500",
  "bg-purple-500",
  "bg-amber-500",
  "bg-pink-500",
  "bg-cyan-500",
  "bg-indigo-500",
  "bg-teal-500",
  "bg-orange-500",
  "bg-slate-500",
];

/**
 * Returns a deterministic Tailwind background color class for sector/category indices.
 */
export function getSectorBgClass(index: number): string {
  return SECTOR_BG_CLASSES[Math.abs(index) % SECTOR_BG_CLASSES.length];
}

/**
 * Returns a CSS class for sector color dots defined in globals.css.
 */
export function getSectorDotClass(index: number): string {
  return `sector-dot-${Math.abs(index) % 10}`;
}

/**
 * Clamps a percentage value between 0 and 100, returning a rounded integer
 * suitable for `data-progress` and `data-position` CSS attribute selectors.
 */
export function clampPct(val: number, min = 0, max = 100): number {
  if (isNaN(val) || !isFinite(val)) return 0;
  return Math.round(Math.min(max, Math.max(min, val)));
}
