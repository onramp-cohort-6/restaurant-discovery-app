'use client';

import useSWR from 'swr';
import type { AdminRestaurantListResponse } from '@repo/contracts';
import { fetcher, type ApiError } from '@/lib/api';

export interface AdminRestaurantFilters {
  q: string;
  claimed?: boolean;
  page: number;
}

// Every restaurant, A to Z. The admin's ID (after #) gives each account its
// own cache entry, because keepPreviousData keeps a list that was cleared.
export function useAdminRestaurants(
  adminId: string,
  { q, claimed, page }: AdminRestaurantFilters,
) {
  const params = new URLSearchParams({ page: String(page) });
  if (q) params.set('q', q);
  if (claimed !== undefined) params.set('claimed', String(claimed));
  const path = `/admin/restaurants?${params}`;
  return useSWR<AdminRestaurantListResponse, ApiError>(
    `${path}#${adminId}`,
    () => fetcher(path),
    { keepPreviousData: true },
  );
}
