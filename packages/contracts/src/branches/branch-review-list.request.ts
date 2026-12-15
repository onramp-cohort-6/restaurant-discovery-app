import { z } from 'zod';

export const BRANCH_REVIEW_PAGE_SIZE = 10;

export const branchReviewSortSchema = z.enum(['recent', 'highest', 'lowest']);
export type BranchReviewSort = z.infer<typeof branchReviewSortSchema>;

// GET /branches/:id/reviews
export const branchReviewListQuerySchema = z.object({
  sort: branchReviewSortSchema.default('recent'),
  page: z.coerce.number().int().min(1).max(1_000).default(1),
});
export type BranchReviewListQuery = z.infer<typeof branchReviewListQuerySchema>;
export type BranchReviewListQueryInput = z.input<
  typeof branchReviewListQuerySchema
>;
