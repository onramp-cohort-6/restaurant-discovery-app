import { z } from 'zod';
import { dateSchema } from '../common/date.schema';
import { myReviewSchema } from './my-review.response';

export const reviewEligibilityStatusSchema = z.enum([
  'ALLOWED',
  'OWN_RESTAURANT', // Owners and managers can't review their own restaurant
  'TOO_SOON', // One review per diner per branch every 7 days
]);
export type ReviewEligibilityStatus = z.infer<
  typeof reviewEligibilityStatusSchema
>;

// GET /branches/:id/review-eligibility: whether the caller can review this
// branch now, so the page can say so before they start writing
export const reviewEligibilityResponseSchema = z.object({
  branch: z.object({
    id: z.uuid(),
    name: z.string(),
    area: z.object({ name: z.string() }),
    address: z.string().nullable(), // Imported listings have none
  }),
  status: reviewEligibilityStatusSchema,
  // TOO_SOON only: when they can write the next one, and the review they wrote,
  // to edit meanwhile (null if they deleted it)
  nextReviewAt: dateSchema.nullable(),
  recentReview: myReviewSchema.nullable(),
});
export type ReviewEligibilityResponse = z.infer<
  typeof reviewEligibilityResponseSchema
>;
