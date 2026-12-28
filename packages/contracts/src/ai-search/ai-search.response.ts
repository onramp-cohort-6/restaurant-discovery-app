import { z } from 'zod';
import { branchCardSchema } from '../branches/branch-card.response';
import { slugSchema } from '../common/slug.schema';

export const AI_SEARCH_RESULT_LIMIT = 5;

// What the AI understood, in the same terms as the browse filters
export const aiSearchFiltersSchema = z.object({
  cuisine: z.array(slugSchema),
  area: z.array(slugSchema),
  city: z.string().nullable(),
  tag: z.array(slugSchema),
  maxPrice: z.number().int().nullable(), // USD per person, inclusive
  openNow: z.boolean(),
});
export type AiSearchFilters = z.infer<typeof aiSearchFiltersSchema>;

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

export const aiSearchResponseSchema = z.object({
  // Best match first
  items: z.array(branchCardSchema).max(AI_SEARCH_RESULT_LIMIT),
  filters: aiSearchFiltersSchema,
  // The one filter left out because nothing matched all of them
  relaxed: aiSearchRelaxedSchema.nullable(),
  // Searches left today; null for admins, who have no limit
  remainingToday: z.number().int().nullable(),
});
export type AiSearchResponse = z.infer<typeof aiSearchResponseSchema>;
