import { z } from 'zod';
import { claimStatusSchema } from './claim-status.schema';

export const ADMIN_CLAIMS_PAGE_SIZE = 20;

// GET /admin/claims: without a status, every claim
export const adminClaimListQuerySchema = z.object({
  status: claimStatusSchema.optional(),
  page: z.coerce.number().int().min(1).max(1_000).default(1),
});
export type AdminClaimListQuery = z.infer<typeof adminClaimListQuerySchema>;
export type AdminClaimListQueryInput = z.input<
  typeof adminClaimListQuerySchema
>;
