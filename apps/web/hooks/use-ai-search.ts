'use client';

import useSWR, { useSWRConfig } from 'swr';
import useSWRImmutable from 'swr/immutable';
import type {
  AiSearchQuotaResponse,
  AiSearchRequest,
  AiSearchResponse,
} from '@repo/contracts';
import { apiPost, type ApiError } from '@/lib/api';
import { aiSearchKeyPrefix } from '@/lib/private-keys';

const QUOTA_KEY = '/ai-search/quota';

// Whether AI search is on, and the searches left today
export function useAiSearchQuota(isSignedIn: boolean) {
  return useSWR<AiSearchQuotaResponse, ApiError>(isSignedIn ? QUOTA_KEY : null);
}

// One step of an AI search. Every request counts towards the daily limit, so
// it never revalidates: going back to a step shows the results it already has.
export function useAiSearch(
  request: AiSearchRequest | null,
  userId: string | undefined,
) {
  const { mutate } = useSWRConfig();
  return useSWRImmutable<AiSearchResponse, Error>(
    request && userId && aiSearchKeyPrefix(userId) + JSON.stringify(request),
    async () => {
      const response = await apiPost<AiSearchResponse>('/ai-search', request);
      void mutate<AiSearchQuotaResponse>(
        QUOTA_KEY,
        (quota) =>
          quota && { ...quota, remainingToday: response.remainingToday },
        { revalidate: false },
      );
      return response;
    },
  );
}
