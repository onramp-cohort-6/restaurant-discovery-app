import { z } from 'zod';
import { adminSearchSchema } from './admin-search.schema';

export const ADMIN_RESTAURANTS_PAGE_SIZE = 20;

// GET /admin/restaurants: q matches the restaurant, a branch or the owner
export const adminRestaurantListQuerySchema = z.object({
  q: adminSearchSchema,
  claimed: z.stringbool().optional(), // Without it, claimed and unclaimed
  page: z.coerce.number().int().min(1).max(1_000).default(1),
});
export type AdminRestaurantListQuery = z.infer<
  typeof adminRestaurantListQuerySchema
>;
