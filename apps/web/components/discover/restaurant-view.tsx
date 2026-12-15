'use client';

import Link from 'next/link';
import { BadgeCheck } from 'lucide-react';
import { useRestaurant } from '@/hooks/use-restaurant';
import { formatPriceRange, initials } from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { BranchCard } from './branch-card';
import { PageMessage } from './page-message';

export function RestaurantView({ id }: { id: string }) {
  const { data: restaurant, error, mutate } = useRestaurant(id);

  if (error && !restaurant) {
    return (
      <PageMessage error={error} what="restaurant" onRetry={() => mutate()} />
    );
  }
  if (!restaurant) {
    return (
      <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-5 px-4 pt-7 pb-20 md:px-8">
        <Skeleton className="h-24 w-2/3 rounded-[20px] bg-sand" />
        <Skeleton className="h-40 rounded-[20px] bg-sand" />
        <Skeleton className="h-40 rounded-[20px] bg-sand" />
      </main>
    );
  }

  const { branches } = restaurant;
  const priceRange = formatPriceRange(
    branches.map((branch) => branch.avgPricePerPerson),
  );

  return (
    <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-7 px-4 pt-6 pb-20 md:px-8">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted [&>li+li]:before:content-['/'] [&>li+li]:before:mr-1.5 [&>li+li]:before:text-line-strong">
          <li>
            <Link href="/search" className="hover:text-terracotta">
              Discover
            </Link>
          </li>
          <li aria-current="page" className="font-medium text-ink">
            {restaurant.name}
          </li>
        </ol>
      </nav>

      <header className="flex flex-wrap items-center gap-5">
        {/* Logos aren't served yet: initials until the owner portal adds them */}
        <span
          aria-hidden
          className="inline-flex size-20 shrink-0 items-center justify-center rounded-full bg-terracotta-soft font-display text-[28px] font-bold text-terracotta"
        >
          {initials(restaurant.name)}
        </span>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[34px] leading-tight font-bold tracking-[-0.02em] md:text-[40px]">
              {restaurant.name}
            </h1>
            {restaurant.claimed && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7efe1] px-3 py-1 text-sm font-semibold text-olive">
                <BadgeCheck className="size-4" aria-hidden />
                Run by the owner
              </span>
            )}
          </div>
          <p className="flex flex-wrap items-center text-[15px] text-ink-muted [&>span+span]:before:mx-2 [&>span+span]:before:text-[#a89887] [&>span+span]:before:content-['·']">
            <span>{restaurant.cuisine.name}</span>
            {priceRange && <span>{priceRange}</span>}
            <span>
              {branches.length}{' '}
              {branches.length === 1 ? 'location' : 'locations'}
            </span>
          </p>
        </div>
      </header>

      <section className="flex flex-wrap items-start gap-6">
        {restaurant.description && (
          <p className="max-w-[70ch] flex-[999_1_480px] text-[17px] leading-relaxed">
            {restaurant.description}
          </p>
        )}
        <div className="flex-[1_1_260px] rounded-[20px] bg-cream-deep p-5">
          <p className="font-semibold">Ratings are per location</p>
          <p className="mt-1 text-sm text-ink-muted">
            Each branch is reviewed on its own, so you know what to expect from
            the one you visit.
          </p>
        </div>
      </section>

      <section
        aria-labelledby="locations-heading"
        className="flex flex-col gap-4"
      >
        <h2
          id="locations-heading"
          className="font-display text-[24px] font-bold tracking-[-0.02em]"
        >
          Locations
        </h2>
        {branches.length === 0 ? (
          <p className="text-sm text-ink-muted">
            This restaurant has no open locations right now.
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {branches.map((branch) => (
              <BranchCard key={branch.id} branch={branch} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
