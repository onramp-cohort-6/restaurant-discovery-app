import { z } from 'zod';
import {
  portalLineSchema,
  portalOptionalTextSchema,
  portalSlugSchema,
} from './portal-text.schema';

// The import's limits, so an imported restaurant can be saved as it is
export const RESTAURANT_NAME_MAX = 200;
export const RESTAURANT_DESCRIPTION_MAX = 5000;

// PATCH /portal/restaurant (owner only). Fields left out stay as they are.
export const portalRestaurantUpdateRequestSchema = z.object({
  name: portalLineSchema(RESTAURANT_NAME_MAX).optional(),
  description: portalOptionalTextSchema(RESTAURANT_DESCRIPTION_MAX).optional(),
  cuisineSlug: portalSlugSchema().optional(),
});
export type PortalRestaurantUpdateRequest = z.infer<
  typeof portalRestaurantUpdateRequestSchema
>;
// What the settings form holds before it is parsed
export type PortalRestaurantUpdateInput = z.input<
  typeof portalRestaurantUpdateRequestSchema
>;
