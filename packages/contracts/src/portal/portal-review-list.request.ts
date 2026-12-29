import { z } from 'zod';

export const PORTAL_REVIEW_LIST_PAGE_SIZE = 10;

export const portalReviewStatusSchema = z.enum(['NEEDS_REPLY', 'REPLIED']);
export type PortalReviewStatus = z.infer<typeof portalReviewStatusSchema>;

// GET /portal/reviews. Without a branch: every branch the caller reaches.
export const portalReviewListQuerySchema = z.object({
  status: portalReviewStatusSchema.default('NEEDS_REPLY'),
  branchId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).max(1_000).default(1),
});
export type PortalReviewListQuery = z.infer<typeof portalReviewListQuerySchema>;
