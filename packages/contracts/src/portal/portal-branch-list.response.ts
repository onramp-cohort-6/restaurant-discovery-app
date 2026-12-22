import { z } from 'zod';

// GET /portal/branches: an owner's branches (archived ones last), or a
// manager's one branch. coverUrl is the first photo's presigned link.
export const portalBranchListItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  area: z.object({ slug: z.string(), name: z.string() }),
  address: z.string().nullable(),
  avgPricePerPerson: z.number().int().nullable(), // USD
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  managers: z.array(z.object({ name: z.string() })),
  archived: z.boolean(),
  coverUrl: z.string().nullable(),
});
export type PortalBranchListItem = z.infer<typeof portalBranchListItemSchema>;

export const portalBranchListResponseSchema = z.object({
  items: z.array(portalBranchListItemSchema),
});
export type PortalBranchListResponse = z.infer<
  typeof portalBranchListResponseSchema
>;
