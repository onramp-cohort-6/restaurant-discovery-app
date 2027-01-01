'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { apiPost, ApiError, fetcher } from '@/lib/api';
import { isPreviousAccountKey, isPrivateKey } from '@/lib/private-keys';
import type {
  LogoutResponse,
  MagicLinkRequest,
  MagicLinkResponse,
  MagicLinkVerifyRequest,
  MagicLinkVerifyResponse,
  MeResponse,
  SignUpRequest,
  SignUpResponse,
} from '@repo/contracts';

interface UseUserOptions {
  redirectOnUnauthenticated?: boolean;
}

interface UseUserReturn {
  /** The signed-in user, with their restaurant membership (null if none) */
  user: MeResponse | undefined;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: ApiError | undefined;
  mutate: () => Promise<unknown>;
}

// Routes where we should NOT redirect on 401
const AUTH_ROUTES = ['/login', '/sign-up', '/auth'];

function isAuthRoute(pathname: string): boolean {
  return AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

// The account this tab last saw: a user ID, null when signed out, undefined
// before the first answer. Shared by every useUser() in the tab.
let lastUserId: string | null | undefined;

export function useUser(options: UseUserOptions = {}): UseUserReturn {
  const { redirectOnUnauthenticated = true } = options;
  const router = useRouter();
  const pathname = usePathname();
  const { mutate: mutateCache } = useSWRConfig();
  // Checked again whenever the tab gets focus: another tab may have signed
  // out or into another account, and every tab shares the session cookie
  const { data, error, isLoading, mutate } = useSWR<MeResponse, ApiError>(
    '/auth/me',
    { revalidateOnFocus: true },
  );

  // When the account changes or the session ends, drop the previous account's
  // private data (claims) and reload what's on screen. Public data stays.
  const userId = error?.status === 401 ? null : data?.id;
  useEffect(() => {
    if (userId === undefined) return;
    if (lastUserId !== undefined && lastUserId !== userId) {
      void mutateCache((key) => isPreviousAccountKey(key, userId), undefined, {
        revalidate: userId !== null,
      });
    }
    lastUserId = userId;
  }, [userId, mutateCache]);

  // Redirect to login if session is invalid (401 Unauthorized)
  // Skip redirect if already on an auth route
  useEffect(() => {
    if (
      redirectOnUnauthenticated &&
      error?.status === 401 &&
      !isAuthRoute(pathname)
    ) {
      router.replace('/login');
    }
  }, [error, redirectOnUnauthenticated, router, pathname]);

  return {
    // SWR keeps the last user after a 401, but nobody is signed in
    user: userId === null ? undefined : data,
    // With no user to keep, SWR counts every recheck as loading. A visitor is
    // signed out until it says otherwise, so nothing on screen should blink.
    isLoading: isLoading && !error,
    isAuthenticated: !!data && !error,
    error,
    mutate,
  };
}

export function useAuth() {
  const { mutate } = useUser();
  const { mutate: mutateCache } = useSWRConfig();

  const requestMagicLink = useCallback(async (data: MagicLinkRequest) => {
    return apiPost<MagicLinkResponse>('/auth/magic-link', data);
  }, []);

  const signUp = useCallback(async (data: SignUpRequest) => {
    return apiPost<SignUpResponse>('/auth/sign-up', data);
  }, []);

  /**
   * Opens an emailed link and returns the account it signed in, or undefined
   * if it couldn't be loaded: the link is spent by then, so that's no failure
   */
  const verifyMagicLink = useCallback(
    async (data: MagicLinkVerifyRequest) => {
      await apiPost<MagicLinkVerifyResponse>('/auth/magic-link/verify', data);
      const me = await fetcher<MeResponse>('/auth/me').catch(() => undefined);
      // Replaces the account this tab had, if it was signed in to another one
      await mutateCache('/auth/me', me, { revalidate: !me });
      return me;
    },
    [mutateCache],
  );

  const logout = useCallback(async () => {
    await apiPost<LogoutResponse>('/auth/logout');
    // Drop the previous account's private data (claims) before anything renders
    await mutateCache(isPrivateKey, undefined, { revalidate: false });
    mutate();
  }, [mutate, mutateCache]);

  return {
    requestMagicLink,
    signUp,
    verifyMagicLink,
    logout,
  };
}
