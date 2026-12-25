// External financial API timeout & retry configurations
export const MF_API_DETAILS_TIMEOUT_MS = 60000 as const;
export const MF_API_DETAILS_RETRIES = 3 as const;
export const MF_API_DETAILS_BACKOFF_MS = 2000 as const;

export const MF_API_SEARCH_TIMEOUT_MS = 10000 as const;
export const MF_API_SEARCH_RETRIES = 2 as const;
export const MF_API_SEARCH_BACKOFF_MS = 1000 as const;

export const AMFI_SIF_API_TIMEOUT_MS = 15000 as const;
export const AMFI_SIF_API_RETRIES = 3 as const;
export const AMFI_SIF_API_BACKOFF_MS = 1500 as const;

export const YAHOO_FINANCE_API_TIMEOUT_MS = 10000 as const;
export const YAHOO_FINANCE_API_RETRIES = 2 as const;
export const YAHOO_FINANCE_API_BACKOFF_MS = 1000 as const;

export const UPVALY_API_TIMEOUT_MS = 8000 as const;
export const UPVALY_API_RETRIES = 2 as const;
export const UPVALY_API_BACKOFF_MS = 1000 as const;

// In-Memory cache TTL configurations
export const MARKET_HOURS_CACHE_TTL_MS = 120000 as const; // 2 minutes
