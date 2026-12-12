import { z } from 'zod';

export const userRoleSchema = z.enum(['SUPER_ADMIN', 'MEMBER']);
export type UserRole = z.infer<typeof userRoleSchema>;
