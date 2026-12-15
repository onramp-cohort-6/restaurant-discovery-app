'use client';

import Link from 'next/link';
import {
  ChevronRight,
  ExternalLink,
  MapPin,
  Phone,
  Star,
  Wallet,
} from 'lucide-react';
import { useBranch } from '@/hooks/use-branch';
import {
  formatPrice,
  formatRating,
  formatTimeOfDay,
  initials,
} from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { BranchReviews } from './branch-reviews';
import { OpeningHoursList } from './opening-hours-list';
import { PageMessage } from './page-message';

const PLACEHOLDER_PHOTO =
  'bg-[repeating-linear-gradient(135deg,#efe8de_0_12px,#f6f1e9_12px_24px)]';

export function BranchView({ id }: { id: string }) {
  const { data: branch, error, mutate } = useBranch(id);

  if (error && !branch) {
    return <PageMessage error={error} what="place" onRetry={() => mutate()} />;
  }
  if (!branch) {
    return (
      <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-5 px-4 pt-7 pb-20 md:px-8">
        <Skeleton className="h-56 rounded-[20px] bg-sand" />
        <Skeleton className="h-10 w-1/2 rounded-xl bg-sand" />
        <Skeleton className="h-64 rounded-[20px] bg-sand" />
      </main>
    );
  }

  const price = formatPrice(branch.avgPricePerPerson);
  const { restaurant } = branch;
  const telephone = branch.phone?.replace(/[^\d+]/g, '');

  return (
    <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-4 pt-6 pb-20 md:px-8">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted [&>li+li]:before:content-['/'] [&>li+li]:before:mr-1.5 [&>li+li]:before:text-line-strong">
          <li>
            <Link href="/search" className="hover:text-terracotta">
              Discover
            </Link>
          </li>
          <li>
            <Link
              href={`/restaurants/${restaurant.id}`}
              className="hover:text-terracotta"
            >
              {restaurant.name}
            </Link>
          </li>
          <li aria-current="page" className="font-medium text-ink">
            {branch.area.name}
          </li>
        </ol>
      </nav>

      {/* No photos in the catalogue yet: a placeholder until branch photos land */}
      <div
        aria-hidden
        className={`relative h-48 rounded-[20px] md:h-64 ${PLACEHOLDER_PHOTO}`}
      >
        <span className="absolute bottom-4 left-4 rounded-full bg-white/90 px-3 py-1 text-sm font-medium text-ink-muted">
          {branch.cuisine.name}
        </span>
      </div>

      <header className="flex flex-col gap-2">
        <h1 className="font-display text-[34px] leading-tight font-bold tracking-[-0.02em] md:text-[40px]">
          {branch.name}
        </h1>
        <p className="flex flex-wrap items-center text-[15px] text-ink-muted [&>span+span]:before:mx-2 [&>span+span]:before:text-[#a89887] [&>span+span]:before:content-['·']">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <Star className="size-4 fill-star text-star" aria-hidden />
            {formatRating(branch.ratingAvg, branch.ratingCount)}
          </span>
          <span>{branch.cuisine.name}</span>
          <span>{branch.area.name}</span>
          {price && <span>{price}</span>}
          <OpenStatus openUntil={branch.openUntil} />
        </p>
      </header>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          {branch.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Tags">
              {branch.tags.map((tag) => (
                <li
                  key={tag.slug}
                  className="inline-flex h-8 items-center rounded-full bg-sand px-3 text-sm font-medium text-[#4a3e35]"
                >
                  {tag.name}
                </li>
              ))}
            </ul>
          )}

          {/* Placeholder for the "What diners say" summary card (M2) */}
          <section
            aria-labelledby="summary-heading"
            className="flex flex-col gap-2 rounded-[20px] border border-dashed border-line-strong bg-cream-deep p-5 md:p-6"
          >
            <h2
              id="summary-heading"
              className="font-display text-[22px] font-bold tracking-[-0.02em]"
            >
              What diners say
            </h2>
            <p className="text-sm text-ink-muted">
              A short summary of this location’s reviews will appear here.
            </p>
          </section>

          <BranchReviews
            branchId={branch.id}
            ratingAvg={branch.ratingAvg}
            restaurantName={restaurant.name}
          />
        </div>

        <aside className="flex w-full flex-col gap-4 md:sticky md:top-4 md:flex-[1_1_300px]">
          <div className="flex flex-col gap-4 rounded-[20px] border border-line bg-white p-5">
            <p className="text-[15px]">
              <OpenStatus openUntil={branch.openUntil} long />
            </p>
            <OpeningHoursList
              hours={branch.openingHours}
              today={branch.today}
            />
            <hr className="border-line" />
            <ul className="flex flex-col gap-3 text-sm">
              {(branch.address || branch.mapUrl) && (
                <li className="flex gap-2.5">
                  <MapPin
                    className="mt-0.5 size-4 shrink-0 text-ink-muted"
                    aria-hidden
                  />
                  <span className="flex flex-col gap-0.5">
                    <span>{branch.address ?? branch.area.name}</span>
                    {branch.mapUrl && (
                      <a
                        href={branch.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-terracotta hover:text-terracotta-dark"
                      >
                        Open in Maps
                        <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    )}
                  </span>
                </li>
              )}
              {branch.phone && (
                <li className="flex gap-2.5">
                  <Phone
                    className="mt-0.5 size-4 shrink-0 text-ink-muted"
                    aria-hidden
                  />
                  <a
                    href={`tel:${telephone}`}
                    className="hover:text-terracotta"
                  >
                    {branch.phone}
                  </a>
                </li>
              )}
              {branch.avgPricePerPerson !== null && (
                <li className="flex gap-2.5">
                  <Wallet
                    className="mt-0.5 size-4 shrink-0 text-ink-muted"
                    aria-hidden
                  />
                  <span>
                    About ${branch.avgPricePerPerson} per person on average
                  </span>
                </li>
              )}
            </ul>
          </div>

          <Link
            href={`/restaurants/${restaurant.id}`}
            className="group flex items-center gap-3 rounded-[20px] border border-line bg-white p-4 hover:border-line-strong"
          >
            <span
              aria-hidden
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-terracotta-soft font-display font-bold text-terracotta"
            >
              {initials(restaurant.name)}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">Part of {restaurant.name}</span>
              <span className="text-sm text-ink-muted">
                {restaurant.branchCount > 1
                  ? `See all ${restaurant.branchCount} locations`
                  : 'See the restaurant'}
              </span>
            </span>
            <ChevronRight
              className="size-4 text-ink-muted group-hover:text-terracotta"
              aria-hidden
            />
          </Link>
        </aside>
      </div>
    </main>
  );
}

function OpenStatus({
  openUntil,
  long = false,
}: {
  openUntil: number | null;
  long?: boolean;
}) {
  if (openUntil === null) {
    return (
      <span className="font-semibold text-terracotta-dark">Closed now</span>
    );
  }
  return (
    <span className="font-semibold text-olive">
      {long
        ? `Open now · closes ${formatTimeOfDay(openUntil)}`
        : `Open until ${formatTimeOfDay(openUntil)}`}
    </span>
  );
}
