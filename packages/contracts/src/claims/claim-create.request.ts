import { z } from 'zod';

// POST /claims and POST /claims/:id/documents are multipart/form-data with the
// files in this field; each file follows UPLOAD_LIMITS.claimDocument
export const CLAIM_DOCUMENTS_FIELD = 'documents';
export const MAX_CLAIM_DOCUMENTS_PER_REQUEST = 3;

// The text fields of POST /claims
export const claimCreateRequestSchema = z.object({
  restaurantId: z.uuid(),
  businessName: z
    .string()
    .trim()
    .min(2, 'Enter the registered business name.')
    .max(200, 'Keep it under 200 characters.'),
  registrationNumber: z
    .string()
    .trim()
    .min(2, 'Enter the commercial registration number.')
    .max(100, 'Keep it under 100 characters.'),
  contactPhone: z
    .string()
    .trim()
    // At least 6 digits, in any usual format: +961 1 234 567, (01) 234-567
    .regex(
      /^(?=(?:\D*\d){6})\+?[\d\s()-]{6,30}$/,
      'Enter a valid phone number.',
    ),
});
export type ClaimCreateRequest = z.infer<typeof claimCreateRequestSchema>;
