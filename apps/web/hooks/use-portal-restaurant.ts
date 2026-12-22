'use client';

import useSWR from 'swr';
import type { PortalRestaurantResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

export const PORTAL_RESTAURANT_KEY = '/portal/restaurant';

// The restaurant's settings: the owner only
export function usePortalRestaurant(enabled = true) {
  return useSWR<PortalRestaurantResponse, ApiError>(
    enabled ? PORTAL_RESTAURANT_KEY : null,
  );
}
