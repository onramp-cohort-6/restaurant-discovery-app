import { z } from 'zod';
import { claimVersionSchema } from './claim-version.request';

// POST /admin/claims/:id/reject and /request-info: the claimant sees the reason
export const claimDecisionRequestSchema = claimVersionSchema.extend({
  reason: z
    .string()
    .trim()
    .min(3, 'Write a short message for the claimant.')
    .max(1_000, 'Keep it under 1,000 characters.'),
});
export type ClaimDecisionRequest = z.infer<typeof claimDecisionRequestSchema>;
