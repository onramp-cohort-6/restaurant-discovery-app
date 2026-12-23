import { z } from 'zod';
import { portalBranchSaveRequestSchema } from './portal-branch-save.request';

// PUT /portal/branches/:id (owner, or the branch's manager): the editor's
// Save, with the `version` the editor loaded. If the branch's details, hours
// or tags changed since, the save is refused with a 409, so it can't undo
// someone else's change.
export const portalBranchUpdateRequestSchema =
  portalBranchSaveRequestSchema.extend({
    version: z.string().min(1).max(64),
  });
export type PortalBranchUpdateRequest = z.infer<
  typeof portalBranchUpdateRequestSchema
>;
