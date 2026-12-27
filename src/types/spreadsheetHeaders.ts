export type HeaderMatchMode = "exact" | "prefix" | "contains";

export interface ColumnSpec<K extends string> {
  key: K;
  label: string;
  aliases: string[];
  required: boolean;
  matchMode?: HeaderMatchMode;
}

export interface HeaderResolutionOptions {
  sheetName?: string;
  maxScanRows?: number;
  ignoreHeadersMatching?: RegExp[];
  requiredAnchorCount?: number;
}

export interface HeaderResolutionResult<K extends string> {
  headerRowIndex: number;
  columnMap: Record<K, number>;
  detectedHeaders: string[];
  missingRequired: string[];
  missingOptional: string[];
  unrecognizedHeaders: string[];
  warnings: string[];
}
