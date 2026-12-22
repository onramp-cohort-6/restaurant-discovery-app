import { z } from 'zod';
import { portalBranchDetailsSchema } from './portal-branch-details.schema';
import { portalOpeningHoursSchema } from './portal-opening-hours.schema';

export const MAX_BRANCH_TAGS = 20;

// PATCH /portal/branches/:id (owner, or the branch's manager): the branch
// editor's Save. Fields left out stay as they are; openingHours replaces the
// whole week, and tagSlugs the branch's whole set of active tags.
export const portalBranchUpdateRequestSchema = portalBranchDetailsSchema
  .partial()
  .extend({
    openingHours: portalOpeningHoursSchema.optional(),
    tagSlugs: z
      .array(z.string().min(1).max(100))
      .max(MAX_BRANCH_TAGS, `At most ${MAX_BRANCH_TAGS} tags`)
      .optional(),
  });
export type PortalBranchUpdateRequest = z.infer<
  typeof portalBranchUpdateRequestSchema
>;
export type PortalBranchUpdateInput = z.input<
  typeof portalBranchUpdateRequestSchema
>;
