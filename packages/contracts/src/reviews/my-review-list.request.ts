import { z } from 'zod';

export const MY_REVIEW_LIST_PAGE_SIZE = 10;

// GET /reviews/mine
export const myReviewListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000).default(1),
});
export type MyReviewListQuery = z.infer<typeof myReviewListQuerySchema>;
