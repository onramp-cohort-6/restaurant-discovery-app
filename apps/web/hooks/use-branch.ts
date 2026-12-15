'use client';

import useSWR from 'swr';
import type { BranchResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

// The branch page: details, hours and open status
export function useBranch(id: string) {
  return useSWR<BranchResponse, ApiError>(`/branches/${id}`);
}
