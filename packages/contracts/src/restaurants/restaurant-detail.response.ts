import { z } from 'zod';

const optionSchema = z.object({ slug: z.string(), name: z.string() });

// One branch in the restaurant page's "Locations"
export const restaurantLocationSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  area: z.object({ slug: z.string(), name: z.string(), city: z.string() }),
  address: z.string().nullable(),
  avgPricePerPerson: z.number().int().nullable(), // USD
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  tags: z.array(optionSchema),
  // Minutes after midnight (0-1439, Asia/Beirut) when the branch closes, or
  // null when it is closed now
  openUntil: z.number().int().min(0).max(1439).nullable(),
  // False when we have no opening hours (imported listings): openUntil is
  // then null, but "closed now" would be wrong
  hasHours: z.boolean(),
});
export type RestaurantLocation = z.infer<typeof restaurantLocationSchema>;

// GET /restaurants/:id: the public restaurant page, with its branches by name
export const restaurantDetailResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  cuisine: optionSchema,
  claimed: z.boolean(),
  branches: z.array(restaurantLocationSchema),
});
export type RestaurantDetailResponse = z.infer<
  typeof restaurantDetailResponseSchema
>;
