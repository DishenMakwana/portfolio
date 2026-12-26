import type { ReactNode } from "react";

export interface EmptyStateCardProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  actionHref?: string;
  actionLabel?: string;
  className?: string;
}
