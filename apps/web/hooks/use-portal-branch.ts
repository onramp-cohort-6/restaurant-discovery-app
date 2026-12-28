'use client';

import useSWR from 'swr';
import type { PortalBranchResponse } from '@repo/contracts';
import { branchKey, useEditor } from '@/components/portal/editor-context';
import type { ApiError } from '@/lib/api';

// One branch, as the branch editor shows it. Its photo links expire after a
// few minutes, and another tab may archive it, so it is fetched again when
// the tab gets focus (the app turns that off by default).
export function usePortalBranch(id: string) {
  return useSWR<PortalBranchResponse, ApiError>(branchKey(useEditor(), id), {
    revalidateOnFocus: true,
  });
}
