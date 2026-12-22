'use client';

import Link from 'next/link';
import type { BranchDetailResponse } from '@repo/contracts';
import { useBranch } from '@/hooks/use-branch';
import { useLastSearchUrl } from '@/hooks/use-last-search';
import {
  beirutNow,
  formatClock,
  formatPricePerPerson,
  initials,
  safeExternalUrl,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { ClaimLink } from '@/components/claims/claim-link';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowRightIcon,
  InfoIcon,
  PinIcon,
  PhoneIcon,
  PriceIcon,
  StarIcon,
} from './icons';
import { LoadError } from './load-error';
import { OpeningHours } from './opening-hours';
import { PhotoPlaceholder } from './photo-placeholder';
import { ReviewList } from './review-list';

// The branch page, as in design Option A screen 3 ("Branch page") and the
// "Unclaimed listing" state
export function BranchDetailView({ id }: { id: string }) {
  const { data, error, isLoading, mutate } = useBranch(id);
  const backHref = useLastSearchUrl();

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-7 px-4 pt-5 pb-20 min-[721px]:px-8">
      {error && !data ? (
        <>
          <Breadcrumb backHref={backHref} />
          <LoadError error={error} what="place" onRetry={() => mutate()} />
        </>
      ) : isLoading || !data ? (
        <BranchSkeleton />
      ) : (
        <BranchDetail branch={data} backHref={backHref} />
      )}
    </main>
  );
}

function Breadcrumb({
  backHref,
  branch,
}: {
  backHref: string;
  branch?: BranchDetailResponse;
}) {
  const { restaurant } = branch ?? {};
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-2 text-sm text-ink-muted"
    >
      <Link
        href={backHref}
        className="font-semibold text-terracotta underline hover:text-terracotta-dark"
      >
        Back to results
      </Link>
      {branch && restaurant && (
        <>
          <span aria-hidden>/</span>
          {/* An unclaimed listing has no restaurant page link, as designed */}
          {restaurant.claimed ? (
            <Link
              href={`/restaurants/${restaurant.id}`}
              className="font-semibold text-terracotta underline hover:text-terracotta-dark"
            >
              {restaurant.name}
            </Link>
          ) : (
            <span>{restaurant.name}</span>
          )}
          <span aria-hidden>/</span>
          <span>{branch.area.name}</span>
        </>
      )}
    </nav>
  );
}

function BranchDetail({
  branch,
  backHref,
}: {
  branch: BranchDetailResponse;
  backHref: string;
}) {
  const { restaurant } = branch;
  const claimed = restaurant.claimed;
  const price = formatPricePerPerson(branch.avgPricePerPerson);
  // Without hours, a null openUntil means "unknown", not "closed"
  const hasHours = branch.openingHours.length > 0;
  const detail = hasHours ? todayDetail(branch) : null;

  return (
    <>
      <Breadcrumb backHref={backHref} branch={branch} />

      {/* No photos in the catalogue yet: the design's empty photo state */}
      <PhotoPlaceholder className="flex h-[260px] items-center justify-center rounded-[24px] p-6 text-center">
        <span className="max-w-[220px] text-sm leading-[1.45] text-ink-muted">
          No photos from the owner yet.
        </span>
      </PhotoPlaceholder>

      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[clamp(36px,5vw,56px)] leading-none font-bold tracking-[-0.02em]">
              {restaurant.name}{' '}
              <span className="font-semibold text-ink-muted">
                {branch.area.name}
              </span>
            </h1>
            {!claimed && <UnclaimedBadge />}
          </div>
          <p className="flex flex-wrap items-center gap-y-1 text-[15px] text-ink-muted [&>span+span]:before:mx-[7px] [&>span+span]:before:text-[#a89887] [&>span+span]:before:content-['·']">
            <span className="inline-flex items-center gap-[5px] font-semibold text-ink">
              <StarIcon size={17} className="text-star" />
              {branch.ratingCount === 0 ? (
                'New'
              ) : (
                <>
                  {branch.ratingAvg?.toFixed(1)}{' '}
                  <span className="font-normal text-ink-muted">
                    ({branch.ratingCount}{' '}
                    {branch.ratingCount === 1 ? 'review' : 'reviews'})
                  </span>
                </>
              )}
            </span>
            <span>{branch.cuisine.name}</span>
            {price && <span>{price}</span>}
            {hasHours && <OpenStatus isOpen={branch.openUntil !== null} />}
          </p>
        </div>
        {/* Save (Favourites, M3) and "Write a review" (Dev 2) go here */}
      </div>

      <div className="flex flex-wrap items-start gap-8">
        <div
          className={cn(
            'flex min-w-0 flex-[999_1_600px] flex-col',
            claimed ? 'gap-9' : 'gap-6',
          )}
        >
          {!claimed && (
            <p className="flex items-start gap-2.5 rounded-[14px] bg-sand px-4 py-3.5 text-sm leading-normal text-ink-muted">
              <InfoIcon size={18} className="mt-px flex-none" />
              <span>
                Details come from public listings. Hours and prices may be out
                of date. Some reviews and ratings may come from public listings
                too.
              </span>
            </p>
          )}

          {branch.tags.length > 0 && (
            <ul aria-label="Tags" className="flex flex-wrap gap-2">
              {branch.tags.map((tag) => (
                <li
                  key={tag.slug}
                  className="inline-flex h-[26px] items-center rounded-full bg-sand px-2.5 text-[13px] font-medium whitespace-nowrap text-[#4a3e35]"
                >
                  {tag.name}
                </li>
              ))}
            </ul>
          )}

          {/* "What diners say" (review summary and scores, Dev 2) goes here */}

          <ReviewList branchId={branch.id} ratingAvg={branch.ratingAvg} />
        </div>

        <aside
          className={cn(
            'flex flex-[1_1_340px] flex-col gap-4',
            claimed && 'sticky top-6',
          )}
        >
          <div
            className={cn(
              'flex flex-col overflow-hidden rounded-[20px] border border-line bg-white p-6',
              claimed ? 'gap-5' : 'gap-4 text-[15px]',
            )}
          >
            {claimed ? (
              <>
                {hasHours && (
                  <TodayStatus
                    isOpen={branch.openUntil !== null}
                    detail={detail}
                  />
                )}
                <OpeningHours
                  hours={branch.openingHours}
                  today={beirutNow().dayOfWeek}
                />
                <div className="h-px bg-line" />
              </>
            ) : hasHours ? (
              <p>
                <OpenStatus isOpen={branch.openUntil !== null} />
                {detail && ` · ${detail}`}{' '}
                <span className="text-ink-muted">(from public listing)</span>
              </p>
            ) : (
              <p className="text-ink-muted">Hours not listed.</p>
            )}
            <Contact branch={branch} price={claimed ? price : null} />
          </div>

          {claimed && (
            <Link
              href={`/restaurants/${restaurant.id}`}
              className="group flex items-center gap-3.5 overflow-hidden rounded-[20px] border border-line bg-white px-5 py-[18px] text-ink"
            >
              <span
                aria-hidden
                className="inline-flex size-12 flex-none items-center justify-center rounded-[14px] bg-terracotta font-display font-extrabold text-white"
              >
                {initials(restaurant.name)}
              </span>
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="font-semibold group-hover:text-terracotta">
                  Part of {restaurant.name}
                </span>
                <span className="text-sm text-ink-muted">
                  {restaurant.branchCount > 1
                    ? `See all ${restaurant.branchCount} locations`
                    : 'See the restaurant'}
                </span>
              </span>
              <ArrowRightIcon size={18} />
            </Link>
          )}
          {!claimed && <ClaimLink restaurantId={restaurant.id} />}
        </aside>
      </div>
    </>
  );
}

function OpenStatus({ isOpen }: { isOpen: boolean }) {
  return isOpen ? (
    <span className="font-semibold text-olive">Open now</span>
  ) : (
    <span className="font-semibold text-terracotta-dark">Closed now</span>
  );
}

// "closes 11:30 pm" when open, "opens 7 pm" when it opens again later today
function todayDetail(branch: BranchDetailResponse): string | null {
  if (branch.openUntil !== null) {
    return `closes ${formatClock(branch.openUntil)}`;
  }
  const { dayOfWeek, minute } = beirutNow();
  const next = branch.openingHours
    .filter((row) => row.dayOfWeek === dayOfWeek && row.opensAt > minute)
    .sort((a, b) => a.opensAt - b.opensAt)[0];
  return next ? `opens ${formatClock(next.opensAt)}` : null;
}

// "Open now · closes 11:30 pm" or "Closed now · opens 7 pm"
function TodayStatus({
  isOpen,
  detail,
}: {
  isOpen: boolean;
  detail: string | null;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden
        className={cn(
          'size-2.5 rounded-full',
          isOpen ? 'bg-olive' : 'bg-terracotta-dark',
        )}
      />
      <p className="text-base">
        <OpenStatus isOpen={isOpen} />
        {detail && ` · ${detail}`}
      </p>
    </div>
  );
}

function Contact({
  branch,
  price,
}: {
  branch: BranchDetailResponse;
  price: string | null;
}) {
  const mapUrl = safeExternalUrl(branch.mapUrl);
  const place = branch.address ?? (mapUrl ? 'See it on the map' : null);

  return (
    <>
      {place && (
        <div className="flex gap-3 text-[15px] leading-[1.45]">
          <PinIcon className="flex-none" />
          {mapUrl ? (
            // The address opens the map: branches have a map link, no coordinates
            <a
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink hover:text-terracotta hover:underline"
            >
              {place}
            </a>
          ) : (
            <span>{place}</span>
          )}
        </div>
      )}
      {branch.phone && (
        <div className="flex gap-3 text-[15px]">
          <PhoneIcon className="flex-none" />
          <a
            href={`tel:${branch.phone.replace(/[^\d+]/g, '')}`}
            className="text-ink underline hover:text-terracotta"
          >
            {branch.phone}
          </a>
        </div>
      )}
      {price && (
        <div className="flex gap-3 text-[15px]">
          <PriceIcon className="flex-none" />
          <span>About {price} on average</span>
        </div>
      )}
    </>
  );
}

function UnclaimedBadge() {
  return (
    <span
      title="Imported from public data. No owner manages this listing yet."
      className="inline-flex h-6 items-center gap-1.5 rounded-full border border-dashed border-[#A89887] px-2.5 text-xs font-semibold tracking-[0.02em] whitespace-nowrap text-ink-muted"
    >
      Unclaimed
    </span>
  );
}

function BranchSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-7">
      <Skeleton className="h-5 w-64 bg-sand" />
      <Skeleton className="h-[260px] rounded-[24px] bg-sand" />
      <Skeleton className="h-12 w-2/3 bg-sand" />
      <Skeleton className="h-5 w-1/2 bg-sand" />
      <div className="flex flex-wrap gap-8">
        <Skeleton className="h-64 flex-[999_1_600px] rounded-[20px] bg-sand" />
        <Skeleton className="h-80 flex-[1_1_340px] rounded-[20px] bg-sand" />
      </div>
    </div>
  );
}
