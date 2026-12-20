import { z } from 'zod';

// POST /admin/embeddings/branches: branches queued for a fresh vector
export const embeddingsRebuildResponseSchema = z.object({
  queued: z.number().int(),
});
export type EmbeddingsRebuildResponse = z.infer<
  typeof embeddingsRebuildResponseSchema
>;
