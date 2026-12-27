import type {
  ColumnSpec,
  HeaderMatchMode,
  HeaderResolutionOptions,
  HeaderResolutionResult,
} from "@/types/spreadsheetHeaders";

function normalizeHeaderLabel(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  return String(raw)
    .trim()
    .toLowerCase()
    .replace(/[_/]+/g, " ")
    .replace(/[()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesAlias(
  normalizedHeader: string,
  alias: string,
  mode: HeaderMatchMode
): boolean {
  if (!normalizedHeader || !alias) return false;
  if (mode === "exact") return normalizedHeader === alias;
  if (mode === "prefix") return normalizedHeader.startsWith(alias);
  return normalizedHeader.includes(alias);
}

function scoreCandidateRow<K extends string>(
  row: unknown[],
  specs: ColumnSpec<K>[]
): number {
  const normalizedCells = row.map((c) => normalizeHeaderLabel(c));
  let matchedCount = 0;

  for (const spec of specs) {
    const mode = spec.matchMode ?? "exact";
    const found = normalizedCells.some((cell) =>
      spec.aliases.some(
        (alias) =>
          cell === alias ||
          (mode !== "exact" && matchesAlias(cell, alias, mode))
      )
    );
    if (found) matchedCount++;
  }

  return matchedCount;
}

function resolveColumnsOnRow<K extends string>(
  headerRow: unknown[],
  headerRowIndex: number,
  specs: ColumnSpec<K>[],
  options: HeaderResolutionOptions
): HeaderResolutionResult<K> {
  const sheetLabel = options.sheetName
    ? `sheet "${options.sheetName}"`
    : "file";
  const rawHeaders: string[] = [];
  const normalizedHeaders: string[] = [];

  for (let i = 0; i < headerRow.length; i++) {
    const raw = String(headerRow[i] ?? "").trim();
    rawHeaders.push(raw);
    normalizedHeaders.push(normalizeHeaderLabel(raw));
  }

  const columnMap = {} as Record<K, number>;
  const claimedCols = new Set<number>();

  for (const spec of specs) {
    columnMap[spec.key] = -1;
  }

  // Pass 1: exact alias matches across all specs so short aliases (e.g. "p&l")
  // never shadow more specific headers (e.g. "p&l %").
  for (const spec of specs) {
    const normalizedAliases = spec.aliases.map((a) => normalizeHeaderLabel(a));
    for (const alias of normalizedAliases) {
      const idx = normalizedHeaders.findIndex(
        (h, colIdx) => !claimedCols.has(colIdx) && h === alias
      );
      if (idx !== -1) {
        columnMap[spec.key] = idx;
        claimedCols.add(idx);
        break;
      }
    }
  }

  // Pass 2: prefix / contains matches for specs that permit non-exact matching.
  for (const spec of specs) {
    if (columnMap[spec.key] !== -1) continue;
    const mode = spec.matchMode ?? "exact";
    if (mode === "exact") continue;

    const normalizedAliases = spec.aliases.map((a) => normalizeHeaderLabel(a));
    for (const alias of normalizedAliases) {
      const idx = normalizedHeaders.findIndex(
        (h, colIdx) => !claimedCols.has(colIdx) && matchesAlias(h, alias, mode)
      );
      if (idx !== -1) {
        columnMap[spec.key] = idx;
        claimedCols.add(idx);
        break;
      }
    }
  }

  const detectedHeaders = rawHeaders.filter((h) => h.length > 0);
  const missingRequired: string[] = [];
  const missingOptional: string[] = [];

  for (const spec of specs) {
    if (columnMap[spec.key] === -1) {
      if (spec.required) {
        missingRequired.push(spec.label);
      } else {
        missingOptional.push(spec.label);
      }
    }
  }

  const ignorePatterns = options.ignoreHeadersMatching ?? [];
  const unrecognizedHeaders: string[] = [];
  for (let i = 0; i < rawHeaders.length; i++) {
    const raw = rawHeaders[i];
    if (!raw || claimedCols.has(i)) continue;
    const isIgnored = ignorePatterns.some((re) => re.test(raw));
    if (!isIgnored) {
      unrecognizedHeaders.push(raw);
    }
  }

  const warnings: string[] = [];
  if (unrecognizedHeaders.length > 0) {
    warnings.push(
      `New/unrecognized column(s) in ${sheetLabel}: ${unrecognizedHeaders.join(", ")}`
    );
  }
  if (missingOptional.length > 0) {
    warnings.push(
      `Optional column(s) not found in ${sheetLabel}: ${missingOptional.join(", ")}`
    );
  }

  if (missingRequired.length > 0) {
    throw new Error(
      `Schema changed in ${sheetLabel}: missing required column(s) [${missingRequired.join(", ")}]. Detected headers: [${detectedHeaders.join(", ")}]`
    );
  }

  return {
    headerRowIndex,
    columnMap,
    detectedHeaders,
    missingRequired,
    missingOptional,
    unrecognizedHeaders,
    warnings,
  };
}

export function resolveTableHeaders<K extends string>(
  rows: unknown[][],
  specs: ColumnSpec<K>[],
  options: HeaderResolutionOptions = {}
): HeaderResolutionResult<K> {
  const sheetLabel = options.sheetName
    ? `sheet "${options.sheetName}"`
    : "file";
  const maxScan = Math.min(options.maxScanRows ?? 25, rows.length);
  const requiredSpecs = specs.filter((s) => s.required);
  const minAnchorCount =
    options.requiredAnchorCount ??
    Math.min(2, Math.max(1, requiredSpecs.length));

  let bestIdx = -1;
  let bestScore = 0;

  for (let i = 0; i < maxScan; i++) {
    const row = rows[i];
    if (!row || !Array.isArray(row) || row.length === 0) continue;

    const reqScore = scoreCandidateRow(row, requiredSpecs);
    const totalScore = scoreCandidateRow(row, specs);
    if (reqScore >= minAnchorCount && totalScore > bestScore) {
      bestScore = totalScore;
      bestIdx = i;
    }
  }

  if (bestIdx === -1) {
    // Fallback: pick row with highest overall spec match if >= 2
    for (let i = 0; i < maxScan; i++) {
      const row = rows[i];
      if (!row || !Array.isArray(row) || row.length === 0) continue;
      const totalScore = scoreCandidateRow(row, specs);
      if (totalScore > bestScore && totalScore >= 2) {
        bestScore = totalScore;
        bestIdx = i;
      }
    }
  }

  if (bestIdx === -1) {
    const expectedCols = requiredSpecs.map((s) => s.label).join(", ");
    throw new Error(
      `Schema changed in ${sheetLabel}: could not locate header row with required column(s) [${expectedCols}].`
    );
  }

  return resolveColumnsOnRow(rows[bestIdx], bestIdx, specs, options);
}

export function resolveObjectRowHeaders<K extends string>(
  sampleRow: Record<string, unknown>,
  specs: ColumnSpec<K>[],
  options: HeaderResolutionOptions = {}
): {
  resolution: HeaderResolutionResult<K>;
  getCell: (row: Record<string, unknown>, key: K) => unknown;
} {
  const keys = Object.keys(sampleRow);
  const resolution = resolveColumnsOnRow(keys, 0, specs, options);

  const getCell = (row: Record<string, unknown>, key: K): unknown => {
    const idx = resolution.columnMap[key];
    if (idx < 0 || idx >= keys.length) return undefined;
    return row[keys[idx]];
  };

  return { resolution, getCell };
}
