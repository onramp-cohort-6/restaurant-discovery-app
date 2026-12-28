'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeft,
  Download,
  Flag,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react';
import { useUser } from '@/hooks/use-auth';
import { useAdminClaims } from '@/hooks/use-admin-claims';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { LogoIcon } from '@/components/discover/icons';
import { LoadError } from '@/components/discover/load-error';
import { SITE_NAME } from '@/components/discover/site-header';

interface AdminPage {
  title: string;
  url: string;
  icon: LucideIcon;
}

const CLAIMS_URL = '/admin/claims';

// The design's admin pages. The ones that don't exist yet are listed so the
// panel reads as the design does, and link once they land.
const PAGES: AdminPage[] = [
  { title: 'Claims queue', url: CLAIMS_URL, icon: ShieldCheck },
  { title: 'Restaurants and owners', url: '/admin/restaurants', icon: Store },
  { title: 'Users', url: '/admin/users', icon: User },
];
const COMING: AdminPage[] = [
  { title: 'Moderation', url: '/admin/moderation', icon: Flag },
  { title: 'Import logs', url: '/admin/imports', icon: Download },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, isLoading, error, mutate } = useUser();

  let content = children;
  // A 401 is handled by useUser, which sends the visitor to sign in
  if (error && !user && error.status !== 401) {
    content = <LoadError error={error} what="page" onRetry={() => mutate()} />;
  } else if (isLoading || !user) {
    content = <Skeleton aria-busy className="h-72 rounded-[20px] bg-sand" />;
  } else if (user.role !== 'SUPER_ADMIN') {
    content = (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-white p-6"
      >
        <p className="font-display text-xl font-bold">
          This page is for Tawla admins
        </p>
        <Link
          href="/search"
          className="inline-flex min-h-10 items-center rounded-full bg-terracotta px-5 text-[15px] font-semibold text-white hover:bg-terracotta-dark"
        >
          Browse restaurants
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink md:flex-row">
      <AdminSidebar name={user?.name} isAdmin={user?.role === 'SUPER_ADMIN'} />
      <main className="min-w-0 flex-1 px-4 py-8 md:px-10">
        <div className="mx-auto flex max-w-[960px] flex-col gap-6">
          {content}
        </div>
      </main>
    </div>
  );
}

function AdminSidebar({ name, isAdmin }: { name?: string; isAdmin: boolean }) {
  const pathname = usePathname();
  const { data } = useAdminClaims({ status: 'PENDING' }, isAdmin);
  const waiting = data?.total;

  return (
    <aside className="flex flex-col gap-6 bg-ink px-4 py-6 text-[#EFE6DB] md:sticky md:top-0 md:h-screen md:w-64 md:flex-none">
      <div className="flex flex-col gap-1.5 px-2">
        <Link
          href="/search"
          className="inline-flex items-center gap-2.5 font-display text-2xl font-extrabold tracking-[-0.04em] text-white"
        >
          <span className="inline-flex size-[28px] items-center justify-center rounded-full bg-terracotta">
            <LogoIcon size={15} />
          </span>
          {SITE_NAME}
        </Link>
        <span className="text-xs font-semibold tracking-[0.08em] text-[#B5A797] uppercase">
          Admin panel
        </span>
      </div>

      <nav aria-label="Admin" className="flex flex-col gap-1">
        {PAGES.map(({ title, url, icon: Icon }) => {
          const active = pathname.startsWith(url);
          return (
            <Link
              key={url}
              href={url}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold',
                active ? 'bg-cream text-ink' : 'hover:bg-white/10',
              )}
            >
              <Icon className="size-4" aria-hidden />
              <span className="flex-1">{title}</span>
              {url === CLAIMS_URL && !!waiting && (
                <span
                  aria-label={`${waiting} waiting`}
                  className="inline-flex min-w-6 items-center justify-center rounded-full bg-terracotta px-1.5 text-xs font-bold text-white"
                >
                  {waiting}
                </span>
              )}
            </Link>
          );
        })}
        {COMING.map(({ title, url, icon: Icon }) => (
          <span
            key={url}
            aria-disabled
            title="Coming soon"
            className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[#8C7E70]"
          >
            <Icon className="size-4" aria-hidden />
            <span className="flex-1">{title}</span>
            <span className="text-[11px] font-medium">Soon</span>
          </span>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-3 border-t border-white/10 px-2 pt-4">
        <Link
          href="/search"
          className="inline-flex items-center gap-2 text-sm font-semibold hover:text-white"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back to {SITE_NAME}
        </Link>
        {name && (
          <span className="flex items-center gap-2.5 text-sm">
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#e9d3b8] text-xs font-bold text-[#5a3322]">
              {initials(name)}
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-semibold text-white">{name}</span>
              <span className="text-xs text-[#B5A797]">Admin</span>
            </span>
          </span>
        )}
      </div>
    </aside>
  );
}
