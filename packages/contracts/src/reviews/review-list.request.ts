import { z } from 'zod';

export const REVIEW_LIST_PAGE_SIZE = 10;

export const reviewSortSchema = z.enum(['recent', 'highest', 'lowest']);
export type ReviewSort = z.infer<typeof reviewSortSchema>;

// GET /branches/:id/reviews
export const reviewListQuerySchema = z.object({
  sort: reviewSortSchema.default('recent'),
  page: z.coerce.number().int().min(1).max(1_000).default(1),
});
export type ReviewListQuery = z.infer<typeof reviewListQuerySchema>;
export type ReviewListQueryInput = z.input<typeof reviewListQuerySchema>;
