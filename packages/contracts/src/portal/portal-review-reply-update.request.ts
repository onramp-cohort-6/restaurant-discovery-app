import { z } from 'zod';
import { portalReviewReplyRequestSchema } from './portal-review-reply.request';

// PATCH /portal/reviews/:id/reply, with the reply's updatedAt as the editor saw
// it: the edit is refused with a 409 if someone else changed the reply since
export const portalReviewReplyUpdateRequestSchema =
  portalReviewReplyRequestSchema.extend({ updatedAt: z.iso.datetime() });
export type PortalReviewReplyUpdateRequest = z.infer<
  typeof portalReviewReplyUpdateRequestSchema
>;
