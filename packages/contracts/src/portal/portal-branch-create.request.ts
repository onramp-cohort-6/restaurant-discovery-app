import { z } from 'zod';
import { portalBranchDetailsSchema } from './portal-branch-details.schema';

// POST /portal/branches (owner only): a new branch, with its details. Hours,
// tags and photos are added in the branch editor afterwards.
export const portalBranchCreateRequestSchema = portalBranchDetailsSchema;
export type PortalBranchCreateRequest = z.infer<
  typeof portalBranchCreateRequestSchema
>;
export type PortalBranchCreateInput = z.input<
  typeof portalBranchCreateRequestSchema
>;
