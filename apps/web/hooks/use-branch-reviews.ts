'use client';

import useSWRInfinite from 'swr/infinite';
import type {
  BranchReviewListResponse,
  BranchReviewSort,
} from '@repo/contracts';
import type { ApiError } from '@/lib/api';

// A branch's reviews, one page at a time ("Show more reviews")
export function useBranchReviews(branchId: string, sort: BranchReviewSort) {
  return useSWRInfinite<BranchReviewListResponse, ApiError>(
    (index, previous: BranchReviewListResponse | null) =>
      previous && index * previous.pageSize >= previous.total
        ? null // No more pages
        : `/branches/${branchId}/reviews?sort=${sort}&page=${index + 1}`,
    { revalidateFirstPage: false },
  );
}
