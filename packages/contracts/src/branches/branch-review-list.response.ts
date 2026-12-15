import { z } from 'zod';
import { branchReviewSchema } from './branch-review.response';

export const branchReviewListResponseSchema = z.object({
  items: z.array(branchReviewSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  // How many visible reviews gave each rating, 5 stars first
  distribution: z.array(
    z.object({
      rating: z.number().int().min(1).max(5),
      count: z.number().int(),
    }),
  ),
});
export type BranchReviewListResponse = z.infer<
  typeof branchReviewListResponseSchema
>;
