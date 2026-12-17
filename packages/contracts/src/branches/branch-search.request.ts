import { z } from 'zod';
import { slugSchema } from '../common/slug.schema';

export const BRANCH_SEARCH_PAGE_SIZE = 20;

export const branchSearchSortSchema = z.enum([
  'relevance', // Closest keyword match first; only with q, otherwise rating
  'rating',
  'price',
  'reviews',
]);
export type BranchSearchSort = z.infer<typeof branchSearchSortSchema>;

// A query-string list: ?tag=quiet&tag=cozy arrives as an array, ?tag=quiet
// as a single string
const slugListSchema = z.preprocess(
  (value) => (value === undefined || Array.isArray(value) ? value : [value]),
  z.array(slugSchema).max(30).optional(),
);

// Postgres text can't hold a null byte: the query would fail with a 500
const noNullByte = (value: string) => !value.includes('\0');
const NO_NULL_BYTE = 'Must not contain a null byte';

// GET /branches: browse and filter, for visitors and diners
export const branchSearchQuerySchema = z.object({
  // Keyword: restaurant, branch, cuisine and area names, cities, and the
  // description
  q: z
    .string()
    .trim()
    .max(100)
    .refine(noNullByte, NO_NULL_BYTE)
    .optional()
    .transform((value) => value || undefined),
  cuisine: slugListSchema, // Any of these cuisines
  area: slugListSchema, // Any of these areas
  city: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .refine(noNullByte, NO_NULL_BYTE)
    .optional(), // e.g. "Beirut"
  tag: slugListSchema, // Any of these tags
  maxPrice: z.coerce.number().int().min(1).max(10_000).optional(), // USD per person, inclusive
  openNow: z.stringbool().optional(),
  sort: branchSearchSortSchema.optional(),
  page: z.coerce.number().int().min(1).max(1_000).default(1),
});
export type BranchSearchQuery = z.infer<typeof branchSearchQuerySchema>;
export type BranchSearchQueryInput = z.input<typeof branchSearchQuerySchema>;
