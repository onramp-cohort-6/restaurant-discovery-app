'use client';

import useSWRInfinite from 'swr/infinite';
import type { ReviewListResponse, ReviewSort } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

// A branch's reviews, one page more each time the diner asks for more
export function useBranchReviews(branchId: string, sort: ReviewSort) {
  const { data, error, isLoading, isValidating, size, setSize, mutate } =
    useSWRInfinite<ReviewListResponse, ApiError>(
      (index, previous: ReviewListResponse | null) => {
        if (previous && previous.page * previous.pageSize >= previous.total) {
          return null; // No more pages
        }
        const params = new URLSearchParams({ sort, page: String(index + 1) });
        return `/branches/${encodeURIComponent(branchId)}/reviews?${params}`;
      },
      {
        // Keep the count and Sort menu on screen while another order loads
        keepPreviousData: true,
        // Refetch every loaded page, so a new review can't leave a gap
        revalidateAll: true,
      },
    );

  const first = data?.[0];
  const reviews = data?.flatMap((page) => page.items) ?? [];
  const isLoadingMore =
    isValidating && data !== undefined && data.length < size;

  return {
    reviews,
    total: first?.total ?? 0,
    starCounts: first?.starCounts ?? [0, 0, 0, 0, 0],
    hasMore: first ? reviews.length < first.total : false,
    error,
    isLoading,
    isLoadingMore,
    loadMore: () => setSize(size + 1),
    retry: () => mutate(),
  };
}
