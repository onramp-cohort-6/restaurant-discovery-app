'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSWRConfig } from 'swr';
import { isPrivateKey } from '@/lib/private-keys';
import {
  ChevronDown,
  LogOut,
  MessageSquareText,
  Settings,
  ShieldCheck,
  Store,
} from 'lucide-react';
import type { LogoutResponse } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { apiPost } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LogoIcon } from './icons';

export const SITE_NAME = 'Tawla';

function initials(firstName: string, lastName: string): string {
  // Not charAt(0), which cuts a character such as 𠮷 in half
  const [first = ''] = firstName;
  const [last = ''] = lastName;
  return (first + last).toUpperCase() || '?';
}

// Header of the diner site, for visitors and signed-in users alike
export function SiteHeader() {
  // Visitors are welcome here: a 401 from /auth/me just means signed out
  const { user, isLoading, isAuthenticated } = useUser({
    redirectOnUnauthenticated: false,
  });
  const { mutate } = useSWRConfig();
  const canReview = user?.role === 'MEMBER'; // Admins don't write reviews

  const signOut = async () => {
    await apiPost<LogoutResponse>('/auth/logout');
    // Drop the account's private data (claims). Public data stays, so a
    // restaurant page keeps showing
    await mutate(isPrivateKey, undefined, { revalidate: false });
    // Then drop the user and ask again: the 401 marks the visitor signed out,
    // and a signed-in page such as /claims sends them to sign in
    void mutate('/auth/me', undefined);
  };

  return (
    <header className="border-b border-line bg-cream text-ink">
      <div className="mx-auto flex h-[72px] w-full max-w-[1440px] items-center gap-5 px-4 md:px-8">
        <Link
          href="/search"
          className="inline-flex items-center gap-2.5 font-display text-[26px] font-extrabold tracking-[-0.04em]"
        >
          <span className="inline-flex size-[30px] items-center justify-center rounded-full bg-terracotta text-white">
            <LogoIcon size={16} />
          </span>
          {SITE_NAME}
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
          <NavLink href="/search" also="/ai-search">
            Discover
          </NavLink>
          {canReview && <NavLink href="/my-reviews">My reviews</NavLink>}
        </nav>

        <div className="flex-1" />

        {isLoading ? null : isAuthenticated && user ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              className="flex min-h-11 items-center gap-2.5 rounded-full border border-line-strong bg-white py-0.5 pr-3 pl-0.5 text-sm font-semibold"
              aria-label={`Account menu, ${user.name}`}
            >
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-[#e9d3b8] text-sm font-bold text-[#5a3322]">
                {initials(user.firstName, user.lastName)}
              </span>
              <span className="hidden sm:inline">{user.firstName}</span>
              <ChevronDown className="size-4 text-ink-muted" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {canReview && (
                // The links above are hidden on a phone
                <DropdownMenuItem asChild className="sm:hidden">
                  <Link href="/my-reviews" className="flex items-center gap-2">
                    <MessageSquareText className="size-4" />
                    My reviews
                  </Link>
                </DropdownMenuItem>
              )}
              {user.role === 'SUPER_ADMIN' ? (
                <DropdownMenuItem asChild>
                  <Link
                    href="/admin/claims"
                    className="flex items-center gap-2"
                  >
                    <ShieldCheck className="size-4" />
                    Claims queue
                  </Link>
                </DropdownMenuItem>
              ) : user.membership ? (
                // Staff can't claim, so the portal takes the claims' place
                <DropdownMenuItem asChild>
                  <Link
                    href="/portal/branches"
                    className="flex items-center gap-2"
                  >
                    <Store className="size-4" />
                    {user.membership.role === 'OWNER'
                      ? 'Owner portal'
                      : 'Your branch'}
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem asChild>
                  <Link href="/claims" className="flex items-center gap-2">
                    <Store className="size-4" />
                    My claims
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href="/settings" className="flex items-center gap-2">
                  <Settings className="size-4" />
                  Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={signOut}
                className="flex items-center gap-2 text-error focus:text-error"
              >
                <LogOut className="size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          // Sign up comes with the sign-up page (M2)
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center px-3 text-[15px] font-semibold hover:text-terracotta"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}

function NavLink({
  href,
  also,
  children,
}: {
  href: string;
  also?: string; // Another page that belongs under this link
  children: ReactNode;
}) {
  const pathname = usePathname();
  return (
    <Link
      href={href}
      aria-current={pathname === href || pathname === also ? 'page' : undefined}
      className={cn(
        'inline-flex min-h-11 items-center rounded-full px-3.5 text-[15px] font-semibold text-ink-muted hover:bg-sand hover:text-ink',
        'aria-[current=page]:bg-sand aria-[current=page]:text-ink',
      )}
    >
      {children}
    </Link>
  );
}
