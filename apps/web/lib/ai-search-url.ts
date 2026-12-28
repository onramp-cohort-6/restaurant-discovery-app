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

export function aiSearchUrl({ query, ...step }: AiSearchRequest): string {
  const params = new URLSearchParams({ q: query });
  if (step.filters) params.set('step', JSON.stringify(step));
  return `/ai-search?${params}`;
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
