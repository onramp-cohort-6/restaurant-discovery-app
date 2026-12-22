'use client';

import useSWR from 'swr';
import type { ClaimListResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

// The signed-in member's ownership claims, newest first. Admins can't claim,
// so they don't load it.
export function useMyClaims(enabled = true) {
  return useSWR<ClaimListResponse, ApiError>(enabled ? '/claims/mine' : null);
}
