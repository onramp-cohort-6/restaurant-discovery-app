import { z } from 'zod';
import { slugSchema } from '../common';

// Response from PUT /account/cuisines
export const accountCuisinesResponseSchema = z.object({
  cuisineSlugs: z.array(slugSchema),
});
export type AccountCuisinesResponse = z.infer<
  typeof accountCuisinesResponseSchema
>;
