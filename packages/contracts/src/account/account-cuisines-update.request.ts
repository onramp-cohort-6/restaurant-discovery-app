import { z } from 'zod';
import { slugSchema } from '../common';

export const FAVOURITE_CUISINE_COUNT = 3;

// Request for PUT /account/cuisines: replaces the favourite cuisines
export const accountCuisinesUpdateRequestSchema = z.object({
  cuisineSlugs: z
    .array(slugSchema)
    .length(FAVOURITE_CUISINE_COUNT, `Pick ${FAVOURITE_CUISINE_COUNT} cuisines`)
    .refine(
      (slugs) => new Set(slugs).size === slugs.length,
      'Pick each cuisine once',
    ),
});
export type AccountCuisinesUpdateRequest = z.infer<
  typeof accountCuisinesUpdateRequestSchema
>;
