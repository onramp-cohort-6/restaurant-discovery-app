import { z } from 'zod';

// GET /portal/restaurant (owner only): the restaurant's settings. The logo
// link is presigned and expires after a few minutes.
export const portalRestaurantResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  cuisine: z.object({ slug: z.string(), name: z.string() }),
  logoUrl: z.string().nullable(),
  branchCount: z.number().int(), // Live branches
});
export type PortalRestaurantResponse = z.infer<
  typeof portalRestaurantResponseSchema
>;
