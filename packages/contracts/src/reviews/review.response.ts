import { z } from 'zod';
import { dateSchema } from '../common/date.schema';
import { reviewReplySchema } from './review-reply.response';

// One review as diners see it on a branch page
export const reviewSchema = z.object({
  id: z.uuid(),
  // "Maya M." for a diner, the listing's name for an imported review, null
  // once the author's account is deleted
  authorName: z.string().nullable(),
  // How many visible reviews the author has written, for a diner's review
  authorReviewCount: z.number().int().nullable(),
  rating: z.number().int().min(1).max(5),
  body: z.string(),
  createdAt: dateSchema,
  reply: reviewReplySchema.nullable(),
});
export type Review = z.infer<typeof reviewSchema>;
