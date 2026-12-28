export const AI_SEARCH_DAILY_LIMIT = 30;

// Moods overlap, so any one asked for is enough. Every other tag is something
// the diner needs (parking, Wi-Fi), so a branch must have all of them.
export const MOOD_TAGS: ReadonlySet<string> = new Set([
  'quiet',
  'cozy',
  'romantic',
  'lively',
]);

// More than the whole catalogue today, so the vectors rank every match
export const AI_SEARCH_MAX_CANDIDATES = 500;

// Someone is waiting for the answer, so shorter than a job's defaults
export const FILTERS_REQUEST = { timeoutMs: 10_000, maxRetries: 1 };
export const REASONS_REQUEST = { timeoutMs: 8_000, maxRetries: 0 };
export const EMBED_REQUEST = { timeoutMs: 5_000, maxRetries: 1 };
