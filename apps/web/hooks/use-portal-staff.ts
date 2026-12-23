'use client';

import useSWR from 'swr';
import type { PortalStaffResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

export const PORTAL_STAFF_KEY = '/portal/staff';

// The restaurant's owner and managers: the owner only
export function usePortalStaff(enabled = true) {
  return useSWR<PortalStaffResponse, ApiError>(
    enabled ? PORTAL_STAFF_KEY : null,
  );
}
