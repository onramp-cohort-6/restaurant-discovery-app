import { z } from 'zod';
import { openingHoursSchema } from './opening-hours.response';

// GET /branches/:id: the branch page, for visitors and diners
export const branchResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  restaurant: z.object({
    id: z.uuid(),
    name: z.string(),
    branchCount: z.number().int(), // Open branches, this one included
  }),
  cuisine: z.object({ slug: z.string(), name: z.string() }),
  area: z.object({ slug: z.string(), name: z.string(), city: z.string() }),
  address: z.string().nullable(),
  mapUrl: z.string().nullable(),
  phone: z.string().nullable(),
  avgPricePerPerson: z.number().int().nullable(), // USD
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  tags: z.array(z.object({ slug: z.string(), name: z.string() })),
  // Sorted by day (Sunday first), then by opening time
  openingHours: z.array(openingHoursSchema),
  // Minutes after midnight (0-1439, Asia/Beirut) when the branch closes, or
  // null when it is closed now
  openUntil: z.number().int().min(0).max(1439).nullable(),
  // Today in Beirut (0 = Sunday), to mark today's hours
  today: z.number().int().min(0).max(6),
});
export type BranchResponse = z.infer<typeof branchResponseSchema>;
