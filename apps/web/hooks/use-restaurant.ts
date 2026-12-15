'use client';

import useSWR from 'swr';
import type { RestaurantResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

// The restaurant page: the listing and its branches
export function useRestaurant(id: string) {
  return useSWR<RestaurantResponse, ApiError>(`/restaurants/${id}`);
}
