import { z } from 'zod';
import { portalBranchDetailsSchema } from './portal-branch-details.schema';
import { portalOpeningHoursSchema } from './portal-opening-hours.schema';
import { portalSlugSchema } from './portal-text.schema';

// Only a guard against oversized requests: the catalogue (21 tags today) is
// the real limit, and every tag must be in it
export const MAX_BRANCH_TAGS = 100;

// POST /portal/branches (owner only), and with a version, PUT
// /portal/branches/:id (portal-branch-update.request.ts): the branch form's Save. It replaces everything it
// holds: the details, the whole week of opening hours (a day with no period
// is closed) and the set of active tags. Photos are saved on their own.
export const portalBranchSaveRequestSchema = portalBranchDetailsSchema.extend({
  openingHours: portalOpeningHoursSchema,
  tagSlugs: z
    .array(portalSlugSchema())
    .max(MAX_BRANCH_TAGS, `At most ${MAX_BRANCH_TAGS} tags`),
});
export type PortalBranchSaveRequest = z.infer<
  typeof portalBranchSaveRequestSchema
>;
// What the branch form holds before it is parsed
export type PortalBranchSaveInput = z.input<
  typeof portalBranchSaveRequestSchema
>;
