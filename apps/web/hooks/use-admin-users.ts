'use client';

import { useMemo } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import type {
  AccountType,
  AdminUserListResponse,
  AdminUserResponse,
  AdminUserRoleRequest,
} from '@repo/contracts';
import { apiPost, apiPut, fetcher, type ApiError } from '@/lib/api';

export interface AdminUserFilters {
  q: string;
  type?: AccountType;
  page: number;
}

// Every account, A to Z. The admin's ID (after #) gives each account its own
// cache entry, because keepPreviousData keeps a list that was cleared.
export function useAdminUsers(
  adminId: string,
  { q, type, page }: AdminUserFilters,
) {
  const params = new URLSearchParams({ page: String(page) });
  if (q) params.set('q', q);
  if (type) params.set('type', type);
  const path = `/admin/users?${params}`;
  return useSWR<AdminUserListResponse, ApiError>(
    `${path}#${adminId}`,
    () => fetcher(path),
    { keepPreviousData: true },
  );
}

// Each change loads the lists again, even a refused one: it means the account
// changed. The restaurants list shows whether an owner is suspended.
export function useAdminUserActions() {
  const { mutate } = useSWRConfig();

  return useMemo(() => {
    const run = async (request: Promise<AdminUserResponse>) => {
      try {
        await request;
      } finally {
        void mutate(
          (key) =>
            typeof key === 'string' &&
            (key.startsWith('/admin/users') ||
              key.startsWith('/admin/restaurants')),
        );
      }
    };
    return {
      suspend: (id: string) => run(apiPost(`/admin/users/${id}/suspend`)),
      reinstate: (id: string) => run(apiPost(`/admin/users/${id}/reinstate`)),
      setRole: (id: string, body: AdminUserRoleRequest) =>
        run(apiPut(`/admin/users/${id}/role`, body)),
    };
  }, [mutate]);
}
