import { z } from 'zod';

// The claim's updatedAt as the caller last saw it. A decision or an upload is
// refused with a 409 if the claim changed since, so nobody acts on documents
// or a request they haven't seen.
export const claimVersionSchema = z.object({
  updatedAt: z.iso.datetime(),
});
export type ClaimVersion = z.infer<typeof claimVersionSchema>;

// POST /admin/claims/:id/approve
export const claimApproveRequestSchema = claimVersionSchema;
export type ClaimApproveRequest = z.infer<typeof claimApproveRequestSchema>;

// The text field of POST /claims/:id/documents (multipart/form-data)
export const claimDocumentsRequestSchema = claimVersionSchema;
export type ClaimDocumentsRequest = z.infer<typeof claimDocumentsRequestSchema>;
