'use client';

import useSWR from 'swr';
import type { CatalogueOptionsResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

// Cuisines, areas by city and tags: they rarely change, fetched once per visit
export function useCatalogueOptions() {
  return useSWR<CatalogueOptionsResponse, ApiError>('/catalogue/options', {
    revalidateIfStale: false,
  });
}
