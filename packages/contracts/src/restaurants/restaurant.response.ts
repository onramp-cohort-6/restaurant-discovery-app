import { z } from 'zod';
import { branchCardSchema } from '../branches/branch-card.response';

// GET /restaurants/:id: the restaurant with all its open branches
export const restaurantResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  cuisine: z.object({ slug: z.string(), name: z.string() }),
  claimed: z.boolean(), // An owner runs the listing
  branches: z.array(branchCardSchema), // Sorted by name
});
export type RestaurantResponse = z.infer<typeof restaurantResponseSchema>;
