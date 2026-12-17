import { z } from 'zod';

// One branch in a list of results
export const branchCardSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  restaurant: z.object({ id: z.uuid(), name: z.string() }),
  cuisine: z.object({ slug: z.string(), name: z.string() }),
  area: z.object({ slug: z.string(), name: z.string(), city: z.string() }),
  avgPricePerPerson: z.number().int().nullable(), // USD
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  tags: z.array(z.object({ slug: z.string(), name: z.string() })),
  // Minutes after midnight (0-1439, Asia/Beirut) when the branch closes, or
  // null when it is closed now
  openUntil: z.number().int().min(0).max(1439).nullable(),
});
export type BranchCard = z.infer<typeof branchCardSchema>;
