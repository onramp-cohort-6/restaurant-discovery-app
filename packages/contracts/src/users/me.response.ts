import { z } from 'zod';
import { userMembershipSchema } from './user-membership.schema';
import { userResponseSchema } from './user.response';

// Response from /auth/me: the user, plus their membership (null for a diner or an admin)
export const meResponseSchema = userResponseSchema.extend({
  membership: userMembershipSchema.nullable(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
