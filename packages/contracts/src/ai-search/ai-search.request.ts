import { z } from 'zod';
import { NO_NULL_BYTE, noNullByte } from '../common/no-null-byte';

// POST /ai-search: a sentence such as "quiet Italian spot under $30 in Hamra"
export const aiSearchRequestSchema = z.object({
  query: z.string().trim().min(3).max(300).refine(noNullByte, NO_NULL_BYTE),
});
export type AiSearchRequest = z.infer<typeof aiSearchRequestSchema>;
