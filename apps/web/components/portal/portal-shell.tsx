'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeft,
  ChartColumn,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Settings,
  Users,
} from 'lucide-react';
import type { PortalContextResponse } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { usePortalContext } from '@/hooks/use-portal';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { LogoIcon } from '@/components/discover/icons';
import { LoadError } from '@/components/discover/load-error';
import { SITE_NAME } from '@/components/discover/site-header';
import { RestaurantMark } from './restaurant-mark';

interface PortalPage {
  title: string;
  url: string;
  icon: LucideIcon;
  ownerOnly?: boolean;
}

// The design's portal pages. Settings, branches, reviews and staff exist; the
// others are listed so the portal reads as the design does, and link once they
// land: the dashboard and analytics (Dev 2).
const PAGES: PortalPage[] = [
  {
    title: 'Restaurant settings',
    url: '/portal/settings',
    icon: Settings,
    ownerOnly: true,
  },
  { title: 'Branches', url: '/portal/branches', icon: MapPin },
  { title: 'Reviews', url: '/portal/reviews', icon: MessageSquare },
  { title: 'Staff', url: '/portal/staff', icon: Users, ownerOnly: true },
];
const COMING: PortalPage[] = [
  { title: 'Dashboard', url: '/portal/dashboard', icon: LayoutDashboard },
  {
    title: 'Analytics and insights',
    url: '/portal/analytics',
    icon: ChartColumn,
    ownerOnly: true,
  },
];

// The owner portal, design Option A: a light sidebar beside each portal page.
// Anyone who isn't an owner or manager sees a notice instead of the page.
export function PortalShell({ children }: { children: React.ReactNode }) {
  const { user, isLoading, error, mutate } = useUser();
  const isStaff = !!user?.membership;
  const portal = usePortalContext(isStaff);

  let content = children;
  // A 401 is handled by useUser, which sends the visitor to sign in
  const failed =
    (error && !user && error.status !== 401
      ? { error, retry: () => mutate() }
      : null) ??
    (portal.error && !portal.data
      ? { error: portal.error, retry: () => void portal.mutate() }
      : null);
  if (failed) {
    content = (
      <LoadError error={failed.error} what="page" onRetry={failed.retry} />
    );
  } else if (isLoading || !user) {
    content = <Skeleton aria-busy className="h-72 rounded-[20px] bg-sand" />;
  } else if (!isStaff) {
    content = (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-white p-6"
      >
        <p className="font-display text-xl font-bold">
          This page is for restaurant owners and managers
        </p>
        <p className="text-ink-muted">
          Own a restaurant listed on {SITE_NAME}? Open its page and choose “This
          is my business” to claim it.
        </p>
        <Link
          href="/search"
          className="inline-flex min-h-10 items-center rounded-full bg-terracotta px-5 text-[15px] font-semibold text-white hover:bg-terracotta-dark"
        >
          Browse restaurants
        </Link>
      </div>
    );
  } else if (!portal.data) {
    content = <Skeleton aria-busy className="h-72 rounded-[20px] bg-sand" />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink md:flex-row">
      <PortalSidebar name={user?.name} context={portal.data} />
      <main className="min-w-0 flex-1 px-4 py-8 md:px-10">
        <div className="mx-auto flex max-w-[1100px] flex-col gap-6">
          {content}
        </div>
      </main>
    </div>
  );
}

function PortalSidebar({
  name,
  context,
}: {
  name?: string;
  context?: PortalContextResponse;
}) {
  const pathname = usePathname();
  const isOwner = context?.role === 'OWNER';
  const visible = (page: PortalPage) => !page.ownerOnly || isOwner;

  return (
    <aside className="flex flex-col gap-5 border-line bg-white px-4 py-6 md:sticky md:top-0 md:h-screen md:w-64 md:flex-none md:border-r">
      <Link
        href="/search"
        className="inline-flex items-center gap-2.5 px-2 font-display text-2xl font-extrabold tracking-[-0.04em]"
      >
        <span className="inline-flex size-[28px] items-center justify-center rounded-full bg-terracotta text-white">
          <LogoIcon size={15} />
        </span>
        {SITE_NAME}
      </Link>

      {context && (
        <div className="flex items-center gap-3 rounded-2xl bg-cream-deep p-3">
          <RestaurantMark
            name={context.restaurant.name}
            logoUrl={context.restaurant.logoUrl}
            className="size-10 rounded-xl text-sm"
          />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate font-semibold">
              {context.restaurant.name}
            </span>
            <span className="truncate text-xs text-ink-muted">
              {context.branch
                ? `Branch manager · ${context.branch.name}`
                : `Owner portal · ${context.restaurant.branchCount} ${
                    context.restaurant.branchCount === 1 ? 'branch' : 'branches'
                  }`}
            </span>
          </span>
        </div>
      )}

      <nav aria-label="Owner portal" className="flex flex-col gap-1">
        {context &&
          PAGES.filter(visible).map(({ title, url, icon: Icon }) => {
            const active = pathname.startsWith(url);
            const waiting =
              url === '/portal/reviews' ? context.needsReplyCount : 0;
            return (
              <Link
                key={url}
                href={url}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold',
                  active ? 'bg-ink text-white' : 'hover:bg-sand',
                )}
              >
                <Icon className="size-4" aria-hidden />
                {title}
                {waiting > 0 && (
                  <span className="ml-auto rounded-full bg-terracotta px-2 py-0.5 text-xs font-bold text-white">
                    {waiting}
                    <span className="sr-only"> waiting for a reply</span>
                  </span>
                )}
              </Link>
            );
          })}
        {context &&
          COMING.filter(visible).map(({ title, url, icon: Icon }) => (
            <span
              key={url}
              aria-disabled
              title="Coming soon"
              className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[#A3958A]"
            >
              <Icon className="size-4" aria-hidden />
              <span className="flex-1">{title}</span>
              <span className="text-[11px] font-medium">Soon</span>
            </span>
          ))}
      </nav>

      <div className="mt-auto flex flex-col gap-3 border-t border-line px-2 pt-4">
        <Link
          href="/search"
          className="inline-flex items-center gap-2 text-sm font-semibold text-ink-muted hover:text-ink"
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
              <span className="font-semibold">{name}</span>
              {context && (
                <span className="text-xs text-ink-muted">
                  {context.role === 'OWNER' ? 'Owner' : 'Branch manager'}
                </span>
              )}
            </span>
          </span>
        )}
      </div>
    </aside>
  );
}
