'use client';

import useSWR from 'swr';
import type { PortalBranchListResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

export const PORTAL_BRANCHES_KEY = '/portal/branches';

// An owner's branches, or a manager's one branch
export function usePortalBranches() {
  return useSWR<PortalBranchListResponse, ApiError>(PORTAL_BRANCHES_KEY);
}
