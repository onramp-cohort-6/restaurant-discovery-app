import { z } from 'zod';
import { branchCardSchema } from './branch-card.response';

export const branchSearchResponseSchema = z.object({
  items: z.array(branchCardSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type BranchSearchResponse = z.infer<typeof branchSearchResponseSchema>;
