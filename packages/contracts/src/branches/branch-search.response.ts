import { z } from 'zod';
import { branchCardSchema } from './branch-card.response';

export const branchSearchResponseSchema = z.object({
  items: z.array(branchCardSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  // Branches per area slug with every filter applied except area and city.
  // An area that isn't listed has none.
  areaCounts: z.record(z.string(), z.number().int()),
});
export type BranchSearchResponse = z.infer<typeof branchSearchResponseSchema>;
