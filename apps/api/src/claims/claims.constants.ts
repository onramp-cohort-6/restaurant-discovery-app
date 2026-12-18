import type { ClaimStatus } from '@repo/db';

export const CLAIMS_QUEUE = 'claims';

export const CLAIMS_JOBS = {
  BACKFILL_REVIEWS: 'backfill-reviews',
};

export interface BackfillReviewsJobData {
  restaurantId: string;
}

// Still waiting for a decision; matches the Claim_one_open_claim_per_user index
export const OPEN_CLAIM_STATUSES: ClaimStatus[] = ['PENDING', 'NEEDS_INFO'];
