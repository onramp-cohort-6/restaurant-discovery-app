import { z } from 'zod';
import { dateSchema } from '../common/date.schema';
import { reviewReplySchema } from './review-reply.response';

const ratingSchema = z.number().int().min(1).max(5);

// A review as its author sees it
export const myReviewSchema = z.object({
  id: z.uuid(),
  branch: z.object({
    id: z.uuid(),
    name: z.string(),
    restaurantId: z.uuid(), // Its own staff can't edit or delete the review
    archived: z.boolean(), // Closed: its page answers 404
  }),
  rating: ratingSchema,
  foodRating: ratingSchema.nullable(),
  serviceRating: ratingSchema.nullable(),
  valueRating: ratingSchema.nullable(),
  quietRating: ratingSchema.nullable(),
  body: z.string(),
  // Hidden by an admin: only the author still sees it. They can delete it, but
  // not edit it.
  hidden: z.boolean(),
  createdAt: dateSchema,
  editedAt: dateSchema.nullable(),
  reply: reviewReplySchema.nullable(),
});
export type MyReview = z.infer<typeof myReviewSchema>;
