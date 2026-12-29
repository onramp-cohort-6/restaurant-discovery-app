import { z } from 'zod';
import { portalReviewReplyRequestSchema } from './portal-review-reply.request';
import { portalReviewReplyVersionSchema } from './portal-review-reply-version.request';

// PATCH /portal/reviews/:id/reply
export const portalReviewReplyUpdateRequestSchema =
  portalReviewReplyRequestSchema.extend(portalReviewReplyVersionSchema.shape);
export type PortalReviewReplyUpdateRequest = z.infer<
  typeof portalReviewReplyUpdateRequestSchema
>;
