'use client';

import { useMemo } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import type {
  PortalReview,
  PortalReviewListQuery,
  PortalReviewListResponse,
  PortalReviewReplyRequest,
  PortalReviewReplyUpdateRequest,
  PortalReviewReplyVersion,
} from '@repo/contracts';
import { ApiError, apiDelete, apiPatch, apiPost, fetcher } from '@/lib/api';

// One page of the reviews inbox: `list` once it has loaded, and `latest`, which
// stays the previous list until then. The user's ID (after #) gives each
// account its own cache entry, because keepPreviousData keeps a cleared list.
export function usePortalReviews(
  userId: string,
  { status, branchId, page }: PortalReviewListQuery,
) {
  const params = new URLSearchParams({ status, page: String(page) });
  if (branchId) params.set('branchId', branchId);
  const path = `/portal/reviews?${params}`;
  const { data, error, mutate } = useSWR<
    { path: string; list: PortalReviewListResponse },
    ApiError
  >(`${path}#${userId}`, async () => ({ path, list: await fetcher(path) }), {
    keepPreviousData: true,
  });
  return {
    // Stays when loading it again fails, unless the caller isn't staff any more
    list: data?.path === path && error?.status !== 403 ? data.list : undefined,
    latest: data?.list,
    error,
    retry: () => void mutate(),
  };
}

// Posting, editing and deleting a reply. Each one then loads the inbox and the
// sidebar's count again.
export function useReplyActions() {
  const { mutate } = useSWRConfig();

  return useMemo(() => {
    const refresh = () =>
      mutate(
        (key) =>
          typeof key === 'string' &&
          (key === '/portal' || key.startsWith('/portal/reviews')),
      );
    const run = async (request: Promise<unknown>) => {
      try {
        await request;
      } catch (error) {
        // Refused: someone else changed it, so show how it is now. A request
        // that got no answer leaves the page, and the typed text, alone.
        if (error instanceof ApiError) await refresh();
        throw error;
      }
      await refresh();
    };
    const path = ({ id }: PortalReview) => `/portal/reviews/${id}/reply`;

    return {
      post: (review: PortalReview, reply: PortalReviewReplyRequest) =>
        run(apiPost(path(review), reply)),
      edit: (review: PortalReview, reply: PortalReviewReplyUpdateRequest) =>
        run(apiPatch(path(review), reply)),
      remove: (review: PortalReview, version: PortalReviewReplyVersion) =>
        run(apiDelete(`${path(review)}?${new URLSearchParams(version)}`)),
    };
  }, [mutate]);
}
