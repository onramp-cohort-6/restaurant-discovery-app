import { z } from 'zod';
import { reviewCreateRequestSchema } from './review-create.request';

// PATCH /reviews/:id. Only the fields sent change; null clears a score.
export const reviewUpdateRequestSchema = reviewCreateRequestSchema
  .partial()
  .refine(
    (changes) => Object.values(changes).some((value) => value !== undefined),
    'Send at least one change',
  );
export type ReviewUpdateRequest = z.infer<typeof reviewUpdateRequestSchema>;
