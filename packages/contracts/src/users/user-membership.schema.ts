import { z } from 'zod';
import { membershipRoleSchema } from './membership-role.schema';

// The restaurant the signed-in user works for, as owner or manager
export const userMembershipSchema = z.object({
  restaurantId: z.uuid(),
  restaurantName: z.string(),
  role: membershipRoleSchema,
});
export type UserMembership = z.infer<typeof userMembershipSchema>;
