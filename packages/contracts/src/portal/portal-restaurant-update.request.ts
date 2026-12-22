import { z } from 'zod';
import {
  portalLineSchema,
  portalOptionalTextSchema,
} from './portal-text.schema';

export const RESTAURANT_NAME_MAX = 120;
export const RESTAURANT_DESCRIPTION_MAX = 2000;

// PATCH /portal/restaurant (owner only). Fields left out stay as they are.
export const portalRestaurantUpdateRequestSchema = z.object({
  name: portalLineSchema(RESTAURANT_NAME_MAX).optional(),
  description: portalOptionalTextSchema(RESTAURANT_DESCRIPTION_MAX).optional(),
  cuisineSlug: z.string().min(1).max(100).optional(),
});
export type PortalRestaurantUpdateRequest = z.infer<
  typeof portalRestaurantUpdateRequestSchema
>;
// What the settings form holds before it is parsed
export type PortalRestaurantUpdateInput = z.input<
  typeof portalRestaurantUpdateRequestSchema
>;
