'use client';

import useSWR from 'swr';
import type {
  AdminClaimListQueryInput,
  AdminClaimListResponse,
} from '@repo/contracts';
import type { ApiError } from '@/lib/api';

// The admin claims queue, oldest first. Without a status, every claim. Only
// admins may read it: anyone else would get a 403, so they don't load it.
export function useAdminClaims(
  { status, page = 1 }: AdminClaimListQueryInput,
  enabled = true,
) {
  const params = new URLSearchParams({ page: String(page) });
  if (status) params.set('status', status);
  return useSWR<AdminClaimListResponse, ApiError>(
    enabled ? `/admin/claims?${params}` : null,
  );
}
