import { z } from 'zod';

// GET /admin/claims/:id/documents/:documentId/download-url: expires in minutes
export const claimDocumentUrlResponseSchema = z.object({ url: z.url() });
export type ClaimDocumentUrlResponse = z.infer<
  typeof claimDocumentUrlResponseSchema
>;
