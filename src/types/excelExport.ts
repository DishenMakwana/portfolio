interface ExcelColumnDefinition {
  header: string;
  key: string;
  width?: number;
}

export interface ExcelExportOptions<
  T extends Record<string, unknown> = Record<string, unknown>,
> {
  sheetName: string;
  columns: ExcelColumnDefinition[];
  data: T[];
  fileName: string;
}
