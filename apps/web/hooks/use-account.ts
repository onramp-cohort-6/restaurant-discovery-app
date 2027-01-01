'use client';

import { useCallback } from 'react';
import { useSWRConfig } from 'swr';
import type {
  AccountCuisinesResponse,
  AccountCuisinesUpdateRequest,
  MeResponse,
} from '@repo/contracts';
import { apiPut } from '@/lib/api';

/** Saves the favourite cuisines, and stops offering them the picker */
export function useSaveCuisines() {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (cuisineSlugs: string[]) => {
      const body: AccountCuisinesUpdateRequest = { cuisineSlugs };
      const saved = await apiPut<AccountCuisinesResponse>(
        '/account/cuisines',
        body,
      );
      await mutate<MeResponse>(
        '/auth/me',
        (me) => me && { ...me, needsCuisines: false },
        { revalidate: false },
      );
      return saved;
    },
    [mutate],
  );
}
