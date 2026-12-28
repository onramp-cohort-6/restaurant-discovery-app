'use client';

import useSWR from 'swr';
import type {
  AdminRestaurantListResponse,
  AdminRestaurantResponse,
} from '@repo/contracts';
import { useEditor } from '@/components/portal/editor-context';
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

// The restaurant an admin edits, inside an EditorContext that names it. The
// settings form reads and saves the same key.
export function useEditedRestaurant() {
  return useSWR<AdminRestaurantResponse, ApiError>(useEditor().restaurantKey);
}
