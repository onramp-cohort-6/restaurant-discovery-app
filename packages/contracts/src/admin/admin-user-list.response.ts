import { z } from 'zod';
import { adminUserResponseSchema } from './admin-user.response';

// GET /admin/users: A to Z
export const adminUserListResponseSchema = z.object({
  items: z.array(adminUserResponseSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type AdminUserListResponse = z.infer<typeof adminUserListResponseSchema>;
