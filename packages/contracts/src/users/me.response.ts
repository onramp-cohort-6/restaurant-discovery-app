import { z } from 'zod';
import { userMembershipSchema } from './user-membership.schema';
import { userResponseSchema } from './user.response';

// Response from /auth/me: the user, plus their membership (null for a diner or an admin)
// and whether to offer them the cuisine picker
export const meResponseSchema = userResponseSchema.extend({
  membership: userMembershipSchema.nullable(),
  // A diner who hasn't picked favourite cuisines; always false for staff and admins
  needsCuisines: z.boolean(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
