/**
 * Centralized formatting utilities for the portfolio app.
 * Import from here instead of defining local helpers in component files.
 */
import { parseHistoryDate } from "./dates";
import {
  DEFAULT_ZERODHA_BADGE_STYLE,
  ZERODHA_BADGE_PALETTE,
} from "@/data/memberMeta";

// ─── Currency Formatters ──────────────────────────────────────────────────────

const INR_CURRENCY_FORMATTERS: Record<number, Intl.NumberFormat> = {
  0: new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }),
  2: new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
};

const INDIAN_NUMBER_FORMATTERS: Record<number, Intl.NumberFormat> = {
  0: new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }),
  2: new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
};

/**
 * Formats a number as an Indian Rupee currency string using Intl.NumberFormat.
 * Example: 1234567 → "₹12,34,567"
 */
export function formatCurrency(val: number, decimals = 2): string {
  const safeVal = Math.abs(val || 0) < 0.005 ? 0 : val;
  const formatter =
    INR_CURRENCY_FORMATTERS[decimals] ??
    (INR_CURRENCY_FORMATTERS[decimals] = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }));
  return formatter.format(safeVal);
}

/**
 * Formats a number in Indian locale with at least 2 decimal places.
 * Returns "—" when value is zero.
 * Example: 1234567.89 → "12,34,567.89" | 0 → "—"
 */
export function formatIndianNumber(val: number, decimals = 2): string {
  if (val === 0) return "—";
  const formatter =
    INDIAN_NUMBER_FORMATTERS[decimals] ??
    (INDIAN_NUMBER_FORMATTERS[decimals] = new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }));
  return formatter.format(val);
}

/**
 * Formats a number in Indian locale with fixed decimal places without currency symbol.
 * Example: 39337602.41 → "3,93,37,602.41" | 0 → "0.00"
 */
export function formatIndianAmount(val: number, decimals = 2): string {
  const safeVal = Math.abs(val || 0) < 0.005 ? 0 : val;
  const formatter =
    INDIAN_NUMBER_FORMATTERS[decimals] ??
    (INDIAN_NUMBER_FORMATTERS[decimals] = new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }));
  return formatter.format(safeVal);
}

/**
 * Formats a number as a compact Indian Rupee amount with Cr / L suffix.
 * Handles negative values and optional explicit plus sign prefix.
 * Example: 10000000 → "₹1.00 Cr" | -1995682.01 → "-₹19.96 L" | (4362456.55, true) → "+₹43.62 L"
 */
export function formatInrCompact(val: number, showSign = false): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : showSign && val > 0 ? "+" : "";
  if (abs >= 1_00_00_000)
    return `${sign}₹${(abs / 1_00_00_000).toFixed(2)}\u00A0Cr`;
  if (abs >= 1_00_000) return `${sign}₹${(abs / 1_00_000).toFixed(2)}\u00A0L`;
  return `${sign}${formatCurrency(abs, 2)}`;
}

/**
 * Formats a number as a short Indian Rupee chart axis tick (Cr / L / K).
 * Example: 45000000 → "₹4.5 Cr" | 1200000 → "₹12 L" | 50000 → "₹50 K"
 */
export function formatAxisRupee(val: number): string {
  if (val >= 10_000_000) return `₹${(val / 10_000_000).toFixed(1)} Cr`;
  if (val >= 100_000) return `₹${(val / 100_000).toFixed(0)} L`;
  if (val >= 1_000) return `₹${(val / 1_000).toFixed(0)} K`;
  return `₹${val}`;
}

// ─── Percent Formatters ───────────────────────────────────────────────────────

/**
 * Formats a signed percentage with sign prefix.
 * Example: 5.23 → "+5.23%" | -2.1 → "-2.10%"
 */
export function formatPercent(val: number): string {
  return `${val >= 0 ? "+" : ""}${val.toFixed(2)}%`;
}

/**
 * Formats a nullable percent value — returns "N/A" when null.
 * Example: null → "N/A" | 5.23 → "+5.23%"
 */
export function formatNullablePercent(val: number | null): string {
  return val === null ? "N/A" : `${val >= 0 ? "+" : ""}${val.toFixed(2)}%`;
}

/**
 * Formats a percentage value to 2 decimal places (no sign prefix).
 * Example: 5.234 → "5.23%"
 */
export function formatPct(val: number): string {
  return `${val.toFixed(2)}%`;
}

// ─── Misc Formatters ─────────────────────────────────────────────────────────

/**
 * Formats mutual fund units or stock shares cleanly without floating-point artifacts.
 * Uses Indian number formatting up to maxDecimals places, stripping redundant trailing zeros.
 * Example: 38.769999999999996 → "38.77", 134.901 → "134.901", 100 → "100"
 */
export function formatUnits(val: number, maxDecimals = 3): string {
  const safe =
    Math.round((val || 0) * Math.pow(10, maxDecimals)) /
    Math.pow(10, maxDecimals);
  return safe.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

/**
 * Formats a signed percentage-point delta.
 * Example: 1.5 → "+1.50 pp" | -0.3 → "-0.30 pp"
 */
export function formatPointDelta(delta: number): string {
  return `${delta >= 0 ? "+" : ""}${delta.toFixed(2)} pp`;
}

// ─── Date & Time Formatters ──────────────────────────────────────────────────

/**
 * Formats a number as an Indian Rupee currency string with exactly 2 decimal places.
 * Example: 1234.56 → "₹1,234.56"
 */
export function formatCurrencyWithDecimals(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

/**
 * Parses a YYYY-MM-DD date string local to the timezone.
 */
export function parseLocalDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00`);
}

/**
 * Formats a local YYYY-MM-DD date string to a human-readable format.
 * Example: "2026-07-13" → "13 Jul 2026"
 */
export function formatLocalDateStr(dateStr: string): string {
  return parseLocalDate(dateStr).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * Formats a standard date string or Date object to a human-readable format.
 * Example: "2026-07-13" or "13-07-2026" → "13 Jul 2026"
 */
export function formatDate(date: string | Date): string {
  const d = typeof date === "string" ? parseHistoryDate(date) : date;
  if (!d || isNaN(d.getTime())) {
    return typeof date === "string" ? date : "N/A";
  }
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatNullableDate(date: string | null): string {
  return date ? formatDate(date) : "N/A";
}

/**
 * Formats a date string or Date object strictly as DD-MM-YYYY.
 * Example: "2026-07-13" → "13-07-2026"
 */
export function formatDateDDMMYYYY(
  date: string | Date | null | undefined
): string {
  if (!date) return "N/A";
  const d = typeof date === "string" ? parseHistoryDate(date) : date;
  if (!d || isNaN(d.getTime())) {
    return typeof date === "string" ? date : "N/A";
  }
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Formats a date string or Date object strictly as DD-MM-YY.
 * Handles UI snapshot labels like "03 Sept 2026" without timezone shift.
 */
export function formatDateDDMMYY(
  date: string | Date | null | undefined
): string {
  if (!date) return "N/A";
  let d: Date;
  if (typeof date === "string") {
    const normalized = date.trim().replace(/\bSept\b/i, "Sep");
    const namedMatch = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(
      normalized
    );
    d = namedMatch
      ? new Date(`${namedMatch[1]} ${namedMatch[2]} ${namedMatch[3]} UTC`)
      : parseHistoryDate(normalized);
  } else {
    d = date;
  }
  if (!d || isNaN(d.getTime())) {
    return typeof date === "string" ? date : "N/A";
  }
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = String(d.getUTCFullYear()).slice(-2);
  return `${day}-${month}-${year}`;
}

/**
 * Formats a date string or Date object strictly as DD/MM/YYYY in Asia/Kolkata (IST).
 * Example: "2026-09-16" or "2026-10-02T16:08:34Z" → "16/09/2026"
 */
export function formatDateSlashDDMMYYYY(
  date: string | Date | null | undefined
): string {
  if (!date) return "N/A";
  const d = typeof date === "string" ? new Date(date) : date;
  if (!d || isNaN(d.getTime())) {
    return typeof date === "string" ? date : "N/A";
  }
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/**
 * Formats an uploaded timestamp to a human-readable string.
 * Example: "2026-07-13T10:20:00Z" → "13 Jul, 10:20 AM"
 */
export function formatUploadedAt(dateStr?: string | null): string {
  if (!dateStr) return "N/A";
  return new Date(dateStr).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}
/**
 * Formats a number as an Indian Rupee currency string with customizable decimal places.
 */
export function formatInr(val: number, decimals = 2): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

/**
 * Formats a holding days count into compact Xyr Ym Zd or Ym Zd or Zd format.
 */
export function formatHoldingYearsAndDays(days: number): string {
  const roundedDays = Math.round(days);
  const yrs = Math.floor(roundedDays / 365);
  const remainingDays = roundedDays % 365;
  const months = Math.floor(remainingDays / 30);
  const finalDays = remainingDays % 30;

  if (yrs === 0) {
    if (months === 0) {
      return `${finalDays}d`;
    }
    if (finalDays === 0) {
      return `${months}m`;
    }
    return `${months}m ${finalDays}d`;
  }

  const parts: string[] = [`${yrs}yr`];
  if (months > 0) {
    parts.push(`${months}m`);
  }
  if (finalDays > 0) {
    parts.push(`${finalDays}d`);
  }
  return parts.join(" ");
}

/**
 * Formats a metric delta/difference value with a fallback label and color.
 * Displays "vs last" suffix for non-null differences.
 */
export function formatMetricDiff(
  diff: number | null | undefined,
  fallbackLabel: string,
  fallbackColor: string
): { sub: string; subColor: string } {
  const hasDiff = diff !== null && diff !== undefined;
  if (!hasDiff) {
    return {
      sub: fallbackLabel,
      subColor: fallbackColor,
    };
  }

  const rounded = Math.round(diff);
  if (rounded === 0 && rounded < 0.5) {
    return {
      sub: "No change",
      subColor: "text-slate-400",
    };
  }

  const isDiffPositive = diff >= 0;
  const sub =
    diff > 0
      ? `+${formatCurrency(diff)} vs last`
      : `${formatCurrency(diff)} vs last`;

  const subColor = isDiffPositive ? "text-emerald-400" : "text-red-400";

  return { sub, subColor };
}

// ─── Member Display Name ──────────────────────────────────────────────────────

/**
 * Returns a short display name for a member.
 * Prefers an explicit DB-stored short/display name when provided,
 * otherwise extracts a clean first token (preserving HUF suffix if present).
 */
export function getMemberShortName(
  fullName: string,
  shortNameOverride?: string | null
): string {
  if (shortNameOverride?.trim()) return shortNameOverride.trim();
  const trimmed = fullName.trim();
  if (!trimmed) return "";
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return parts[0];
  const isHuf = /\bHUF\b|\(HUF\)/i.test(trimmed);
  if (isHuf) {
    return `${parts[0]} HUF`;
  }
  return parts[0] || "";
}

/**
 * Checks whether a family member is deceased based on DB accountStatus.
 */
export function isMemberDeceased(accountStatus?: string | null): boolean {
  return accountStatus?.trim().toUpperCase() === "DECEASED";
}

/**
 * Returns the correct fund details page URL.
 * Automatically handles sold/zero-balance funds with `sold_` prefix and converts negative IDs.
 */
export function getFundDetailsUrl(
  holdingId: number | string | null | undefined,
  isSoldOrZeroBalance = false
): string {
  if (holdingId === null || holdingId === undefined) return "/holdings";
  const strId = String(holdingId).trim();
  if (strId.startsWith("msfl_") || strId.startsWith("z_")) {
    return `/fund/${strId}`;
  }
  if (strId.startsWith("sold_")) {
    const rawNum = strId.replace(/^sold_/, "").replace(/^-/, "");
    return `/fund/sold_${rawNum}`;
  }
  const numericId = parseInt(strId, 10);
  if (isNaN(numericId)) return `/fund/${strId}`;

  if (numericId < 0 || isSoldOrZeroBalance) {
    return `/fund/sold_${Math.abs(numericId)}`;
  }
  return `/fund/${numericId}`;
}

/**
 * Formats a clean asset display name from symbol and scheme/company name,
 * avoiding duplicate labels (e.g. "WAAREEENER - WAAREEENER" or "FUND NAME - FUND NAME").
 */
export function formatAssetDisplayName(
  symbol?: string | null,
  schemeName?: string | null
): string {
  const cleanSymbol = (symbol || "").trim();
  const cleanName = (schemeName || "").trim();

  if (!cleanSymbol && !cleanName) return "—";
  if (!cleanSymbol) return cleanName;
  if (!cleanName) return cleanSymbol;

  // If identical, case-insensitive
  if (cleanSymbol.toLowerCase() === cleanName.toLowerCase()) {
    return cleanName;
  }

  // If schemeName already starts with symbol
  if (cleanName.toLowerCase().startsWith(cleanSymbol.toLowerCase())) {
    return cleanName;
  }

  return `${cleanSymbol} - ${cleanName}`;
}

/**
 * Returns a clean short name for a Zerodha member from a DB-provided short/full name or clientId.
 */
export function formatZerodhaMemberShortName(
  clientIdOrName?: string | null,
  shortNameOverride?: string | null
): string {
  if (shortNameOverride?.trim()) return shortNameOverride.trim();
  if (!clientIdOrName) return "";
  const raw = clientIdOrName.trim();
  if (!raw) return "";
  const parts = raw.split(/\s+/);
  if (parts.length === 1) return raw;
  return parts[0] || raw;
}

/**
 * Returns theme-aware Tailwind badge CSS classes for a given Zerodha client ID,
 * preferring an explicit DB style override and falling back to a deterministic palette hash.
 */
export function getZerodhaClientBadgeStyle(
  clientId?: string | null,
  badgeStyleOverride?: string | null
): string {
  if (badgeStyleOverride?.trim()) return badgeStyleOverride.trim();
  if (!clientId) return DEFAULT_ZERODHA_BADGE_STYLE;
  let hash = 0;
  for (let i = 0; i < clientId.length; i++) {
    hash = (hash * 31 + clientId.charCodeAt(i)) >>> 0;
  }
  return (
    ZERODHA_BADGE_PALETTE[hash % ZERODHA_BADGE_PALETTE.length] ||
    DEFAULT_ZERODHA_BADGE_STYLE
  );
}

/**
 * Formats a clean Zerodha account label with short name and clientId.
 */
export function formatZerodhaAccountName(
  clientId?: string | null,
  memberName?: string | null,
  shortNameOverride?: string | null
): string {
  const shortName =
    shortNameOverride?.trim() || memberName?.trim()
      ? formatZerodhaMemberShortName(memberName, shortNameOverride)
      : "";
  const cleanId = (clientId || "").trim();

  if (
    shortName &&
    cleanId &&
    shortName.toUpperCase() !== cleanId.toUpperCase()
  ) {
    return `${shortName} (${cleanId})`;
  }
  if (shortName) return shortName;
  if (cleanId) return cleanId;
  return "Zerodha Account";
}

/**
 * Formats ATH metric value as either currency or index points.
 */
export function formatAthVal(v: number, isCurrency: boolean): string {
  return isCurrency
    ? formatCurrency(v)
    : v.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
}

/**
 * Formats ATH metric difference with +/- sign as currency or index points.
 */
export function formatAthDiffAmount(v: number, isCurrency: boolean): string {
  if (Math.abs(v) < 0.01) return isCurrency ? "₹0.00" : "0.00 pts";
  const sign = v > 0 ? "+" : "-";
  const absVal = Math.abs(v);
  return isCurrency
    ? `${sign}${formatCurrency(absVal)}`
    : `${sign}${absVal.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} pts`;
}

/**
 * Formats values in FY tracker tables (currency or percentage).
 */
export function formatFyTableValue(
  value: number,
  isPercentRow: boolean
): string {
  return Number.isNaN(value)
    ? "-"
    : isPercentRow
      ? value.toFixed(2) + "%"
      : formatCurrency(value);
}

/**
 * Converts polar coordinates to Cartesian coordinates for SVG arcs.
 */
export function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

/**
 * Formats SVG coordinate numbers to fixed precision strings.
 */
export function formatSvgCoordinate(value: number): string {
  return value.toFixed(6);
}
