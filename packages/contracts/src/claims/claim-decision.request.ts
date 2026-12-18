import { z } from 'zod';

// POST /admin/claims/:id/reject and /request-info: the claimant sees the reason
export const claimDecisionRequestSchema = z.object({
  reason: z.string().trim().min(3).max(1_000),
});
export type ClaimDecisionRequest = z.infer<typeof claimDecisionRequestSchema>;
