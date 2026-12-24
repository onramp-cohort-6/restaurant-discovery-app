import { z } from 'zod';

// POST /portal/staff (owner only): an existing account becomes the manager of
// one branch. The email is normalized as sign-in does (magic-link.request.ts).
export const portalStaffAddRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter an email address')),
  branchId: z.uuid('Pick a branch'),
});
export type PortalStaffAddRequest = z.infer<typeof portalStaffAddRequestSchema>;
