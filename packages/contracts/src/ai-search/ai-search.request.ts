import { z } from 'zod';
import { NO_NULL_BYTE, noNullByte } from '../common/no-null-byte';
import { aiSearchFiltersSchema } from './ai-search-filters.schema';

export const AI_SEARCH_QUERY_MAX = 300;
export const AI_SEARCH_MAX_FOLLOW_UPS = 10;

// What a diner types: a search or a follow-up
export const aiSearchSentenceSchema = z
  .string()
  .trim()
  .min(3)
  .max(AI_SEARCH_QUERY_MAX)
  .refine(noNullByte, NO_NULL_BYTE);

// POST /ai-search, three ways:
// - query: a new search, "quiet Italian spot under $30 in Hamra"
// - query, filters and refinement: a follow-up such as "make it cheaper"
//   changes the filters of the results on screen
// - query and filters: exactly these filters, after the diner removed one
export const aiSearchRequestSchema = z
  .object({
    query: aiSearchSentenceSchema,
    filters: aiSearchFiltersSchema.optional(),
    refinement: aiSearchSentenceSchema.optional(),
    // Follow-ups already in the filters, oldest first: they still count for
    // the ranking ("with a sea view" has no filter)
    earlier: z
      .array(aiSearchSentenceSchema)
      .max(AI_SEARCH_MAX_FOLLOW_UPS)
      .optional(),
    // Average price of the results on screen, so "cheaper" means cheaper than
    // those when no price limit is set
    averagePrice: z.number().int().min(1).max(10_000).optional(),
  })
  .refine(({ filters, refinement }) => !refinement || filters, {
    path: ['filters'],
    message: 'A follow-up needs the current filters',
  });
export type AiSearchRequest = z.infer<typeof aiSearchRequestSchema>;
