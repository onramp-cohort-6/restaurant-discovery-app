'use client';

import { useMemo } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import type {
  MyReview,
  MyReviewListResponse,
  ReviewCreateRequest,
  ReviewEligibilityResponse,
  ReviewUpdateRequest,
} from '@repo/contracts';
import { apiDelete, apiPatch, apiPost, type ApiError } from '@/lib/api';

// The signed-in diner's own reviews, newest first
export function useMyReviews(page: number) {
  return useSWR<MyReviewListResponse, ApiError>(`/reviews/mine?page=${page}`, {
    keepPreviousData: true,
  });
}

// Whether the diner can review this branch now. Null while they are signed out.
export function useReviewEligibility(branchId: string | null) {
  return useSWR<ReviewEligibilityResponse, ApiError>(
    branchId && `/branches/${encodeURIComponent(branchId)}/review-eligibility`,
  );
}

// Writing, editing and deleting. Each one loads again what shows the review:
// the branch page, its reviews, the diner's own list and their eligibility.
export function useReviewActions() {
  const { mutate } = useSWRConfig();

  return useMemo(() => {
    const refresh = (branchId: string) => {
      void mutate(
        (key) =>
          typeof key === 'string' &&
          (key.startsWith(`/branches/${branchId}`) ||
            key.startsWith('/reviews/mine')),
      );
    };

    return {
      create: async (branchId: string, review: ReviewCreateRequest) => {
        await apiPost<MyReview>(`/branches/${branchId}/reviews`, review);
        refresh(branchId);
      },
      update: async (review: MyReview, changes: ReviewUpdateRequest) => {
        await apiPatch<MyReview>(`/reviews/${review.id}`, changes);
        refresh(review.branch.id);
      },
      remove: async (review: MyReview) => {
        await apiDelete(`/reviews/${review.id}`);
        refresh(review.branch.id);
      },
    };
  }, [mutate]);
}
