import type React from "react";
import type { ReportRef } from "./upload-tracker";

export type HeaderIconName =
  | "layout-dashboard"
  | "users"
  | "table"
  | "repeat"
  | "rocket"
  | "pie-chart"
  | "arrow-left-right"
  | "calendar-range"
  | "calendar-days"
  | "coins"
  | "git-merge"
  | "shield-check"
  | "briefcase"
  | "lightbulb"
  | "trending-up"
  | "zap"
  | "layers"
  | "line-chart"
  | "history"
  | "calculator"
  | "file-spreadsheet"
  | "file-text"
  | "compass"
  | "bookmark"
  | "landmark"
  | "wallet"
  | "candlestick-chart"
  | "cpu"
  | "sliders-horizontal"
  | "link-2";

export interface HeaderClientProps {
  /**
   * Main title or breadcrumb title for the header (defaults to "Family Portfolio")
   */
  title?: React.ReactNode;

  /**
   * Name of the icon to display next to the title (serializable across RSC)
   */
  iconName?: HeaderIconName;

  /**
   * Optional badge / chip (e.g. sub-tab indicator or metadata badge)
   */
  badge?: React.ReactNode;

  /**
   * Count of unmapped funds to display alert link if > 0
   */
  unmappedCount?: number;

  /**
   * Custom content on the left side (overrides/augments default title block)
   */
  leftContent?: React.ReactNode;

  /**
   * Custom controls or action buttons rendered on the right side
   */
  rightContent?: React.ReactNode;

  /**
   * Hide the global page search button (defaults to false)
   */
  hideSearch?: boolean;

  /**
   * Hide the notification bell button (defaults to false)
   */
  hideNotifications?: boolean;

  /**
   * Hide the Refresh Caches button (defaults to false)
   */
  hideRefresh?: boolean;

  /**
   * Hide the Synced NAV button (defaults to false)
   */
  hideSyncNav?: boolean;

  /**
   * Custom refresh callback (defaults to globalRefreshAction)
   */
  onRefresh?: () => Promise<void>;

  /**
   * Custom sync NAV callback (defaults to syncNavAction)
   */
  onSyncNav?: () => Promise<void>;

  /**
   * Legacy / optional props for backward compatibility
   */
  reportsList?: ReportRef[];
  selectedReport?: ReportRef | null;
}

export interface SidebarNavProps {
  collapsed: boolean;
}

export interface MappingLinkProps {
  unmappedCount: number;
  reportId?: number | null;
}

export type LoadingVariant = "page" | "section";

export interface LoadingProps {
  title?: string;
  subtitle?: string;
  variant?: LoadingVariant;
  className?: string;
}

export interface RouteLoadingMeta {
  title: string;
  subtitle: string;
}

export interface ViewportDimensions {
  width: number;
  height: number;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
}
