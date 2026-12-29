import { z } from 'zod';
import { portalReviewSchema } from './portal-review.response';

// GET /portal/reviews: newest first. Reviews diners can't see (deleted,
// hidden, or of an archived branch) aren't in it.
export const portalReviewListResponseSchema = z.object({
  items: z.array(portalReviewSchema),
  total: z.number().int(),
  // Both tabs' totals, for the branch asked for
  counts: z.object({
    needsReply: z.number().int(),
    replied: z.number().int(),
  }),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type PortalReviewListResponse = z.infer<
  typeof portalReviewListResponseSchema
>;
