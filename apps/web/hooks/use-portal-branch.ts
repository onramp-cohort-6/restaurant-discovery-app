'use client';

import useSWR from 'swr';
import type { PortalBranchResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

export const portalBranchKey = (id: string) =>
  `/portal/branches/${encodeURIComponent(id)}`;

// One branch, as the branch editor shows it. Its photo links expire after a
// few minutes, so it is fetched again when the tab gets focus.
export function usePortalBranch(id: string) {
  return useSWR<PortalBranchResponse, ApiError>(portalBranchKey(id));
}
