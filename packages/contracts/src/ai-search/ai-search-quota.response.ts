import { z } from 'zod';

// GET /ai-search/quota
export const aiSearchQuotaResponseSchema = z.object({
  // False when the server has no AI key: hide AI search
  enabled: z.boolean(),
  // Both null for admins, who have no limit
  dailyLimit: z.number().int().nullable(),
  remainingToday: z.number().int().nullable(),
});
export type AiSearchQuotaResponse = z.infer<typeof aiSearchQuotaResponseSchema>;
