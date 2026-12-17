'use client';

import useSWR from 'swr';
import type { BranchSearchQuery, BranchSearchResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';
import { toQueryString } from '@/lib/search-filters';

// Browse and filter. Keeps the last results on screen while the next load.
export function useBranchSearch(filters: BranchSearchQuery) {
  const queryString = toQueryString(filters);
  return useSWR<BranchSearchResponse, ApiError>(
    `/branches${queryString ? `?${queryString}` : ''}`,
    { keepPreviousData: true },
  );
}
