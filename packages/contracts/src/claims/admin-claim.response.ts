import { z } from 'zod';
import { dateSchema } from '../common';
import { claimResponseSchema } from './claim.response';

// A claim as an admin sees it
export const adminClaimResponseSchema = claimResponseSchema.extend({
  restaurant: z.object({
    id: z.uuid(),
    name: z.string(),
    claimedAt: dateSchema.nullable(),
  }),
  claimant: z.object({ id: z.uuid(), name: z.string(), email: z.email() }),
  // Other open claims on the same restaurant; approving this one rejects them
  competingClaims: z.number().int(),
});
export type AdminClaimResponse = z.infer<typeof adminClaimResponseSchema>;
