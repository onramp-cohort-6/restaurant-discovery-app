import { z } from 'zod';
import { membershipRoleSchema } from '../users/membership-role.schema';

// GET /portal/staff (owner only): the owner first, then each manager with
// their branch. Adding, moving and removing a manager answer with it too.
export const portalStaffMemberSchema = z.object({
  id: z.uuid(), // The membership's, not the user's
  role: membershipRoleSchema,
  name: z.string(),
  email: z.string(),
  // The manager's branch; null for the owner
  branch: z.object({ id: z.uuid(), name: z.string() }).nullable(),
});
export type PortalStaffMember = z.infer<typeof portalStaffMemberSchema>;

export const portalStaffResponseSchema = z.object({
  items: z.array(portalStaffMemberSchema),
});
export type PortalStaffResponse = z.infer<typeof portalStaffResponseSchema>;
