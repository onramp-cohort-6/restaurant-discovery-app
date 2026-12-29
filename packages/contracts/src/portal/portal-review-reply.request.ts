import { z } from 'zod';
import { NO_NULL_BYTE, noNullByte } from '../common/no-null-byte';

export const REVIEW_REPLY_MAX_LENGTH = 2_000;

// POST /portal/reviews/:id/reply
export const portalReviewReplyRequestSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write your reply first')
    .max(
      REVIEW_REPLY_MAX_LENGTH,
      `Keep your reply to ${REVIEW_REPLY_MAX_LENGTH.toLocaleString('en-US')} characters`,
    )
    .refine(noNullByte, NO_NULL_BYTE),
});
export type PortalReviewReplyRequest = z.infer<
  typeof portalReviewReplyRequestSchema
>;
