import { z } from 'zod';
import { NO_NULL_BYTE, noNullByte } from '../common/no-null-byte';
import { slugSchema } from '../common/slug.schema';

// What the AI understood, in the same terms as the browse filters. The page
// sends it back to adjust a search.
export const aiSearchFiltersSchema = z.object({
  cuisine: z.array(slugSchema).max(100),
  area: z.array(slugSchema).max(100),
  city: z.string().min(1).max(60).refine(noNullByte, NO_NULL_BYTE).nullable(),
  tag: z.array(slugSchema).max(100),
  maxPrice: z.number().int().min(1).max(10_000).nullable(), // USD per person, inclusive
  openNow: z.boolean(),
});
export type AiSearchFilters = z.infer<typeof aiSearchFiltersSchema>;
