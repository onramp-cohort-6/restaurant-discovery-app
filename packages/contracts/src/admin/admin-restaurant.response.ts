import { z } from 'zod';
import { portalRestaurantResponseSchema } from '../portal/portal-restaurant.response';

// GET and PATCH /admin/restaurants/:id: what its owner sees in the settings,
// plus what an admin needs to know before editing
export const adminRestaurantResponseSchema =
  portalRestaurantResponseSchema.extend({
    claimed: z.boolean(),
    // The next import replaces edits to it: it was imported, and no owner has
    // claimed it yet
    overwrittenByImport: z.boolean(),
  });
export type AdminRestaurantResponse = z.infer<
  typeof adminRestaurantResponseSchema
>;
