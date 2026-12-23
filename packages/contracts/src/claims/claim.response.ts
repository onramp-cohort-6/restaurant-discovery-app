import { z } from 'zod';
import { dateSchema } from '../common';
import { claimStatusSchema } from './claim-status.schema';

// Metadata only. Admins download the file through
// GET /admin/claims/:id/documents/:documentId/download-url
export const claimDocumentSchema = z.object({
  id: z.uuid(),
  originalName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  createdAt: dateSchema,
});
export type ClaimDocumentResponse = z.infer<typeof claimDocumentSchema>;

// A claim as its claimant sees it
export const claimResponseSchema = z.object({
  id: z.uuid(),
  status: claimStatusSchema,
  restaurant: z.object({ id: z.uuid(), name: z.string() }),
  businessName: z.string(),
  registrationNumber: z.string(),
  contactPhone: z.string(),
  decisionReason: z.string().nullable(), // Why it was rejected, or what proof is missing
  reviewedAt: dateSchema.nullable(),
  createdAt: dateSchema,
  // Changes with every decision and upload: send it back with the next one
  updatedAt: dateSchema,
  documents: z.array(claimDocumentSchema),
});
export type ClaimResponse = z.infer<typeof claimResponseSchema>;
