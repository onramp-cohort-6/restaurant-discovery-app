'use client';

import useSWR from 'swr';
import type { RestaurantDetailResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

// The public restaurant page, with its branches
export function useRestaurant(id: string) {
  return useSWR<RestaurantDetailResponse, ApiError>(
    `/restaurants/${encodeURIComponent(id)}`,
  );
}
