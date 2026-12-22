import { z } from 'zod';
import { userRoleSchema } from './user-role.schema';

// A user as the API exposes it (/auth/me adds the membership: see me.response.ts)
export const userResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  role: userRoleSchema,
  isConfirmed: z.boolean(),
});
export type UserResponse = z.infer<typeof userResponseSchema>;
