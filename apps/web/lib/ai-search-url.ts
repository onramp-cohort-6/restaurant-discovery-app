import {
  AI_SEARCH_MAX_FOLLOW_UPS,
  AI_SEARCH_QUERY_MAX,
  aiSearchRequestSchema,
  type AiSearchFilters,
  type AiSearchRequest,
} from '@repo/contracts';

// Each step of an AI search is a URL: /ai-search?q=quiet+Italian, plus "step"
// (filters and follow-ups) after the first. So Back and Undo work, and coming
// back to a step shows its cached results without another search.

export function aiSearchUrl(request: AiSearchRequest): string {
  const { query, filters, refinement, earlier, averagePrice } = request;
  const params = new URLSearchParams({ q: query });
  if (filters) {
    // Always in this order: the same step must give the same URL
    const step = { filters, refinement, earlier, averagePrice };
    params.set('step', JSON.stringify(step));
  }
  return `/ai-search?${params}`;
}

// Which step each one came from, for Undo. Not the browser's Back: the diner may
// have opened a result in between. Lost on a reload, as the results are.
const previousSteps = new Map<string, string>();

export function nextStepUrl(
  current: AiSearchRequest,
  next: AiSearchRequest,
): string {
  const url = aiSearchUrl(next);
  previousSteps.set(url, aiSearchUrl(current));
  return url;
}

// The step before a follow-up. On a link opened directly we don't have it, so
// search again with the filters the follow-up started from.
export function undoUrl(current: AiSearchRequest): string {
  const { query, filters, earlier } = current;
  return (
    previousSteps.get(aiSearchUrl(current)) ??
    aiSearchUrl({ query, filters, earlier })
  );
}

// The page with the search box, filled in with a search to change
export function editSearchUrl(query: string): string {
  return `/ai-search?${new URLSearchParams({ draft: query })}`;
}

// Null when there is no search in the URL, or not one we can send
export function readAiSearch(params: URLSearchParams): AiSearchRequest | null {
  try {
    const step: unknown = JSON.parse(params.get('step') ?? '{}');
    const parsed = aiSearchRequestSchema.safeParse({
      ...(step as object),
      query: params.get('q'),
    });
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function readDraft(params: URLSearchParams): string {
  return (params.get('draft') ?? params.get('q') ?? '').slice(
    0,
    AI_SEARCH_QUERY_MAX,
  );
}

function followUps({ earlier = [], refinement }: AiSearchRequest): string[] {
  return [...earlier, ...(refinement ? [refinement] : [])].slice(
    -AI_SEARCH_MAX_FOLLOW_UPS,
  );
}

// The next step after the diner changes a filter themselves
export function withFilters(
  current: AiSearchRequest,
  filters: AiSearchFilters,
): AiSearchRequest {
  return { query: current.query, earlier: followUps(current), filters };
}

// The next step after a follow-up such as "make it cheaper"
export function withFollowUp(
  current: AiSearchRequest,
  filters: AiSearchFilters,
  refinement: string,
  averagePrice: number | undefined,
): AiSearchRequest {
  return { ...withFilters(current, filters), refinement, averagePrice };
}
