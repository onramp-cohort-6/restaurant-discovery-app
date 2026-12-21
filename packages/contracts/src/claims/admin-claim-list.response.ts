import { z } from 'zod';
import { adminClaimResponseSchema } from './admin-claim.response';

// GET /admin/claims: oldest first, so nobody waits behind newer claims
export const adminClaimListResponseSchema = z.object({
  items: z.array(adminClaimResponseSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type AdminClaimListResponse = z.infer<
  typeof adminClaimListResponseSchema
>;
