import type { ReactNode } from "react";

export interface SafeResponsiveContainerProps {
  children: ReactNode;
  width?: number | `${number}%`;
  height?: number | `${number}%`;
  minWidth?: number;
  minHeight?: number;
  className?: string;
}
