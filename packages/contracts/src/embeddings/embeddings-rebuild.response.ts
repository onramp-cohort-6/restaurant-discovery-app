import { z } from 'zod';

// POST /admin/embeddings/branches: branches queued, the live ones for a fresh
// vector and the archived ones that still have a vector for its removal
export const embeddingsRebuildResponseSchema = z.object({
  queued: z.number().int(),
});
export type EmbeddingsRebuildResponse = z.infer<
  typeof embeddingsRebuildResponseSchema
>;
