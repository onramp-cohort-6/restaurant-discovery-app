import { z } from 'zod';
import { claimResponseSchema } from './claim.response';

// GET /claims/mine: the caller's claims, newest first
export const claimListResponseSchema = z.object({
  items: z.array(claimResponseSchema),
});
export type ClaimListResponse = z.infer<typeof claimListResponseSchema>;
