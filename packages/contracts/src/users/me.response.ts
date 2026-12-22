import { z } from 'zod';
import { membershipRoleSchema } from './membership-role.schema';
import { userResponseSchema } from './user.response';

// The restaurant the signed-in user works for, as owner or manager
export const userMembershipSchema = z.object({
  restaurantId: z.uuid(),
  restaurantName: z.string(),
  role: membershipRoleSchema,
});
export type UserMembership = z.infer<typeof userMembershipSchema>;

// Response from /auth/me: the user, plus their membership (null for a diner or an admin)
export const meResponseSchema = userResponseSchema.extend({
  membership: userMembershipSchema.nullable(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
