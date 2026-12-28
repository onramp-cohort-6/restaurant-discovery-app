'use client';

import useSWR from 'swr';
import type { PortalBranchListResponse } from '@repo/contracts';
import { useEditor } from '@/components/portal/editor-context';
import type { ApiError } from '@/lib/api';

// An owner's branches, a manager's one branch, or those of the restaurant an
// admin edits
export function usePortalBranches() {
  return useSWR<PortalBranchListResponse, ApiError>(useEditor().branchesKey);
}
