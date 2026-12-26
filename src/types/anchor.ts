import type { ReactNode } from "react";

export interface SectionAnchorProps {
  /** URL hash slug without leading "#", e.g. "risk-kpi" */
  id: string;
  /** Accessible label for the copy-link button, e.g. "Portfolio Risk & Volatility" */
  label: string;
  children: ReactNode;
  className?: string;
}
