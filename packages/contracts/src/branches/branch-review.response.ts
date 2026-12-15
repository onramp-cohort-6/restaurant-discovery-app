import { z } from 'zod';
import { dateSchema } from '../common/date.schema';

// One visible review on the branch page (not deleted, not hidden)
export const branchReviewSchema = z.object({
  id: z.uuid(),
  // "Rita S." for a diner, the name as imported for an imported review
  authorName: z.string(),
  rating: z.number().int().min(1).max(5),
  body: z.string(),
  createdAt: dateSchema,
  editedAt: dateSchema.nullable(),
  // The restaurant's public reply, if any
  reply: z.object({ body: z.string(), createdAt: dateSchema }).nullable(),
});
export type BranchReview = z.infer<typeof branchReviewSchema>;
