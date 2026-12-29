import { z } from 'zod';
import { membershipRoleSchema } from '../users/membership-role.schema';

// GET /portal: what the owner portal's shell shows for the signed-in staff
// member. branchCount counts live branches (one for a manager: their own).
export const portalContextResponseSchema = z.object({
  role: membershipRoleSchema,
  restaurant: z.object({
    id: z.uuid(),
    name: z.string(),
    logoUrl: z.string().nullable(),
    branchCount: z.number().int(),
  }),
  // A manager's branch; null for an owner
  branch: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  needsReplyCount: z.number().int(), // Reviews waiting for a reply
});
export type PortalContextResponse = z.infer<typeof portalContextResponseSchema>;
