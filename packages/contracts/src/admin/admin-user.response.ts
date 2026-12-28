import { z } from 'zod';
import { dateSchema } from '../common';
import { membershipRoleSchema } from '../users/membership-role.schema';
import { userRoleSchema } from '../users/user-role.schema';

// An account as an admin sees it
export const adminUserResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  role: userRoleSchema,
  suspendedAt: dateSchema.nullable(),
  // Where they work, if they do; a manager's branch, null for an owner
  membership: z
    .object({
      role: membershipRoleSchema,
      restaurantName: z.string(),
      branchName: z.string().nullable(),
    })
    .nullable(),
  // The restaurant they have a claim waiting on, if any
  openClaim: z.object({ restaurantName: z.string() }).nullable(),
});
export type AdminUserResponse = z.infer<typeof adminUserResponseSchema>;
