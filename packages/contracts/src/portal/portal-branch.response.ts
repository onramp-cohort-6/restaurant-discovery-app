import { z } from 'zod';
import { openingHoursSchema } from '../branches/branch-detail.response';
import { tagSourceSchema } from './tag-source.schema';

// GET /portal/branches/:id: everything the branch editor shows. Tags are the
// branch's active ones; photos are in their order (the first is the cover),
// each with a presigned link that expires after a few minutes. `version`
// stands for what the editor saves (details, hours, active tags): Save sends
// it back, and gets a 409 if it no longer matches.
export const portalBranchResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  area: z.object({ slug: z.string(), name: z.string(), city: z.string() }),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  mapUrl: z.string().nullable(),
  avgPricePerPerson: z.number().int().nullable(), // USD
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  archived: z.boolean(),
  // Sorted by day, then by opening time
  openingHours: z.array(openingHoursSchema),
  tags: z.array(
    z.object({ slug: z.string(), name: z.string(), source: tagSourceSchema }),
  ),
  photos: z.array(z.object({ id: z.uuid(), url: z.string() })),
  version: z.string(),
});
export type PortalBranchResponse = z.infer<typeof portalBranchResponseSchema>;
