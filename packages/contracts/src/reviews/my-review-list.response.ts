import { z } from 'zod';
import { myReviewSchema } from './my-review.response';

// GET /reviews/mine: the caller's reviews, newest first, without deleted ones
export const myReviewListResponseSchema = z.object({
  items: z.array(myReviewSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type MyReviewListResponse = z.infer<typeof myReviewListResponseSchema>;
