/**
 * Helper utilities to normalize mutual fund scheme names, stock symbols, and folio numbers
 * for fuzzy deduplication and canonical matching across reports, uploads, Zerodha, MSFL, and SIP mandates.
 */

/**
 * Strips non-alphanumeric characters from folio numbers for robust matching.
 * e.g. "18033850/06" -> "1803385006", "910123305456 " -> "910123305456", "30721178/46" -> "3072117846"
 */
export function cleanFolioNumber(folio: string | null | undefined): string {
  if (!folio) return "";
  return folio
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Normalizes mutual fund and equity scheme names into a canonical format to prevent duplicates
 * caused by minor variations across CAS, CAMS, Karvy, Zerodha, MSFL, and broker Excel statements.
 */
export function normalizeSchemeName(name: string | null | undefined): string {
  if (!name) return "";

  let s = name.toLowerCase().trim();

  // Strip broker trailing instrument suffixes like "-MF", "-EQ", "-BE", "-BL", "-ETF"
  s = s.replace(/[\s-]+(mf|eq|etf|be|bl)$/i, "").trim();

  // 1. Convert common symbol substitutions
  s = s.replace(/&/g, " and ");

  // 2. Standardize AMC names & prefixes
  s = s
    .replace(/\baditya\s*birla\s*(sun\s*life|sl)\b/g, "absl")
    .replace(/\bicici\s*prudential\b/g, "icicipru")
    .replace(/\bicici\s*pru\b/g, "icicipru")
    .replace(/\bfranklin\s*templeton\b/g, "franklin")
    .replace(/\bfranklin\s*india\b/g, "franklin")
    .replace(/\bnippon\s*india\b/g, "nippon")
    .replace(/\bkotak\s*mahindra\b/g, "kotak")
    .replace(/\binvesco\s*india\b/g, "invesco")
    .replace(/\bpgim\s*india\b/g, "pgim")
    .replace(/\bbajaj\s*finserv\b/g, "bajaj")
    .replace(/\bsapphire\s*sif\b/g, "sapphire");

  // 3. Standardize Cap & Category keywords
  s = s
    .replace(/\blarge\s*and\s*mid\s*cap\b/g, "largemidcap")
    .replace(/\blarge\s*and\s*midcap\b/g, "largemidcap")
    .replace(/\blarge\s*mid\s*cap\b/g, "largemidcap")
    .replace(/\blarge\s*midcap\b/g, "largemidcap")
    .replace(/\bflexi\s*cap\b/g, "flexicap")
    .replace(/\bmulti\s*cap\b/g, "multicap")
    .replace(/\bmid\s*cap\b/g, "midcap")
    .replace(/\bsmall\s*cap\b/g, "smallcap")
    .replace(/\blarge\s*cap\b/g, "largecap")
    .replace(/\bmulti\s*asset(\s*allocation)?\b/g, "multiasset")
    .replace(/\bequity\s*and\s*debt\b/g, "aggressivehybrid")
    .replace(/\bequity\s*debt\b/g, "aggressivehybrid")
    .replace(/\baggressive\s*hybrid\b/g, "aggressivehybrid")
    .replace(/\bultra\s*short(\s*duration|\s*term)?\b/g, "ultrashort")
    .replace(/\blow\s*duration\b/g, "lowduration")
    .replace(/\bshort\s*term\s*income\b/g, "shorttermincome")
    .replace(/\bst\s*income\b/g, "shorttermincome")
    .replace(/\bmedium\s*term(\s*plan)?\b/g, "mediumterm")
    .replace(/\b(elss\s*tax\s*saver|tax\s*saver|elss)\b/g, "elss")
    .replace(/\bfocused\s*(equity|fund)\b/g, "focused")
    .replace(/\bsavings\s*fund\b/g, "savings")
    .replace(/\bliquid\s*fund\b/g, "liquid")
    .replace(/\bcredit\s*risk\b/g, "creditrisk");

  // 4. Standardize Plan and Option tokens
  s = s
    .replace(/\bdirect\s*(plan)?\b/g, "direct")
    .replace(/\bregular\s*(plan)?\b/g, "reg")
    .replace(/\breg\s*plan\b/g, "reg")
    .replace(/\bgrowth(\s*option)?\b/g, "g")
    .replace(/\(g\)/g, "g")
    .replace(/\bdividend\b/g, "idcw")
    .replace(/\bincome\s*distribution\s*cum\s*capital\s*withdrawal\b/g, "idcw")
    .replace(/\(y\)/g, "y")
    .replace(/\bclosed\b/g, "");

  // 5. Remove all non-alphanumerics
  return s.replace(/[^a-z0-9]/g, "");
}
