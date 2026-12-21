'use client';

import useSWR from 'swr';
import type { BranchDetailResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

// The public branch page
export function useBranch(id: string) {
  return useSWR<BranchDetailResponse, ApiError>(
    `/branches/${encodeURIComponent(id)}`,
  );
}
