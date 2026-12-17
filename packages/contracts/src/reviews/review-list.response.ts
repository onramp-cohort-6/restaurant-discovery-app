import { z } from 'zod';
import { reviewSchema } from './review.response';

// A branch's visible reviews, one page at a time
export const reviewListResponseSchema = z.object({
  items: z.array(reviewSchema),
  total: z.number().int(),
  // How many visible reviews gave 1, 2, 3, 4 and 5 stars (index 0 = 1 star)
  starCounts: z.array(z.number().int()).length(5),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type ReviewListResponse = z.infer<typeof reviewListResponseSchema>;
