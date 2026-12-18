import { z } from 'zod';

export const claimStatusSchema = z.enum([
  'PENDING', // Waiting for an admin
  'NEEDS_INFO', // The admin asked for more proof; adding a document reopens it
  'APPROVED',
  'REJECTED',
]);
export type ClaimStatus = z.infer<typeof claimStatusSchema>;
