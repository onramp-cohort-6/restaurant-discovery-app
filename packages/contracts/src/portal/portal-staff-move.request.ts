import { z } from 'zod';

// PATCH /portal/staff/:id (owner only): the manager's new branch
export const portalStaffMoveRequestSchema = z.object({
  branchId: z.uuid('Pick a branch'),
});
export type PortalStaffMoveRequest = z.infer<
  typeof portalStaffMoveRequestSchema
>;
