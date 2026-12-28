import { z } from 'zod';
import { adminSearchSchema } from './admin-search.schema';

export const ADMIN_USERS_PAGE_SIZE = 20;

// What a person is on Tawla: their platform role and membership in one word.
// A diner is a member who doesn't work for a restaurant.
export const accountTypeSchema = z.enum(['DINER', 'OWNER', 'MANAGER', 'ADMIN']);
export type AccountType = z.infer<typeof accountTypeSchema>;

// GET /admin/users: q matches the name or the email
export const adminUserListQuerySchema = z.object({
  q: adminSearchSchema,
  type: accountTypeSchema.optional(),
  page: z.coerce.number().int().min(1).max(1_000).default(1),
});
export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;
