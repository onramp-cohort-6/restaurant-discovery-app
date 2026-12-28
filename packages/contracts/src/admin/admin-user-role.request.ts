import { z } from 'zod';
import { userRoleSchema } from '../users/user-role.schema';

// PUT /admin/users/:id/role: gives or removes admin access. Owners come from
// approved claims, and managers from the owner's staff page.
export const adminUserRoleRequestSchema = z.object({ role: userRoleSchema });
export type AdminUserRoleRequest = z.infer<typeof adminUserRoleRequestSchema>;
