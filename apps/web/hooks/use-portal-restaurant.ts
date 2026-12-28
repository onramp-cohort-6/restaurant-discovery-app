'use client';

import useSWR from 'swr';
import type { PortalRestaurantResponse } from '@repo/contracts';
import { useEditor } from '@/components/portal/editor-context';
import type { ApiError } from '@/lib/api';

// The restaurant's settings: its owner or an admin only
export function usePortalRestaurant(enabled = true) {
  const { restaurantKey } = useEditor();
  return useSWR<PortalRestaurantResponse, ApiError>(
    enabled ? restaurantKey : null,
  );
}
