import {
  branchSearchQuerySchema,
  type BranchSearchQuery,
} from '@repo/contracts';

// The browse filters live in the URL (/search?cuisine=italian&openNow=true),
// so a search can be shared and survives a reload

const LIST_KEYS = ['cuisine', 'area', 'tag'] as const;

// Reads the filters from the URL; a bad URL falls back to no filters
export function readFilters(params: URLSearchParams): BranchSearchQuery {
  const raw: Record<string, string | string[]> = {};
  for (const [key, value] of params) {
    raw[key] = (LIST_KEYS as readonly string[]).includes(key)
      ? params.getAll(key)
      : value;
  }
  const parsed = branchSearchQuerySchema.safeParse(raw);
  return parsed.success ? parsed.data : branchSearchQuerySchema.parse({});
}

// Writes the filters back as a query string, leaving out empty ones
export function toQueryString(filters: BranchSearchQuery): string {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  for (const key of LIST_KEYS) {
    for (const value of filters[key] ?? []) params.append(key, value);
  }
  if (filters.city) params.set('city', filters.city);
  if (filters.maxPrice !== undefined) {
    params.set('maxPrice', String(filters.maxPrice));
  }
  if (filters.openNow) params.set('openNow', 'true');
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.page > 1) params.set('page', String(filters.page));
  return params.toString();
}

export const EMPTY_FILTERS: BranchSearchQuery = branchSearchQuerySchema.parse(
  {},
);
