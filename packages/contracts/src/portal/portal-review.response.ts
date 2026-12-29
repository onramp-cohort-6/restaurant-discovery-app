import { z } from 'zod';
import { dateSchema } from '../common/date.schema';
import { reviewReplySchema } from '../reviews/review-reply.response';

const ratingSchema = z.number().int().min(1).max(5);

// A review as the restaurant's staff see it. Posting and editing a reply
// answer with it too.
export const portalReviewSchema = z.object({
  id: z.uuid(),
  branch: z.object({ id: z.uuid(), name: z.string() }),
  authorName: z.string().nullable(), // As diners see it: "Maya M."
  rating: ratingSchema,
  foodRating: ratingSchema.nullable(),
  serviceRating: ratingSchema.nullable(),
  valueRating: ratingSchema.nullable(),
  quietRating: ratingSchema.nullable(),
  body: z.string(),
  createdAt: dateSchema,
  editedAt: dateSchema.nullable(),
  // Its updatedAt goes back with an edit or a delete
  reply: reviewReplySchema.extend({ updatedAt: dateSchema }).nullable(),
});
export type PortalReview = z.infer<typeof portalReviewSchema>;
