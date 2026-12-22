import { z } from 'zod';

// OWNER runs the restaurant and all its branches; MANAGER runs one branch
export const membershipRoleSchema = z.enum(['OWNER', 'MANAGER']);
export type MembershipRole = z.infer<typeof membershipRoleSchema>;
