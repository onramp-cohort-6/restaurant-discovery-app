import { z } from 'zod';
import { branchCardSchema } from '../branches/branch-card.response';
import { aiSearchFiltersSchema } from './ai-search-filters.schema';

export const AI_SEARCH_RESULT_LIMIT = 5;

// "mood" is tags like quiet or cozy, "needs" the other tags (parking, Wi-Fi);
// "place" is the areas and the city together
export const aiSearchRelaxedSchema = z.enum([
  'openNow',
  'mood',
  'maxPrice',
  'needs',
  'place',
  'cuisine',
]);
export type AiSearchRelaxed = z.infer<typeof aiSearchRelaxedSchema>;

export const aiSearchResultSchema = branchCardSchema.extend({
  // One line on why it fits; null when the AI couldn't write one
  reason: z.string().nullable(),
});
export type AiSearchResult = z.infer<typeof aiSearchResultSchema>;

export const aiSearchResponseSchema = z.object({
  // Best match first
  items: z.array(aiSearchResultSchema).max(AI_SEARCH_RESULT_LIMIT),
  // What the diner asked for
  filters: aiSearchFiltersSchema,
  // What the results match: the same, unless one filter was left out
  applied: aiSearchFiltersSchema,
  // The one filter left out because nothing matched all of them
  relaxed: aiSearchRelaxedSchema.nullable(),
  // Searches left today; null for admins, who have no limit
  remainingToday: z.number().int().nullable(),
});
export type AiSearchResponse = z.infer<typeof aiSearchResponseSchema>;
