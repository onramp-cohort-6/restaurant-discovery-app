import { z } from 'zod';
import { dateSchema } from '../common';

export const adminRestaurantListItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  cuisine: z.string(),
  claimedAt: dateSchema.nullable(),
  branchCount: z.number().int(), // Live branches
  archivedBranchCount: z.number().int(),
  owner: z
    .object({ name: z.string(), email: z.email(), suspended: z.boolean() })
    .nullable(),
  openClaims: z.number().int(),
  // The last time an import changed the listing, or skipped it because it is
  // claimed. An import doesn't log a listing it leaves unchanged.
  lastImport: z
    .object({ at: dateSchema, skippedAsClaimed: z.boolean() })
    .nullable(),
});
export type AdminRestaurantListItem = z.infer<
  typeof adminRestaurantListItemSchema
>;

// GET /admin/restaurants: A to Z
export const adminRestaurantListResponseSchema = z.object({
  items: z.array(adminRestaurantListItemSchema),
  total: z.number().int(),
  branchTotal: z.number().int(), // Live branches of every restaurant found
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type AdminRestaurantListResponse = z.infer<
  typeof adminRestaurantListResponseSchema
>;
