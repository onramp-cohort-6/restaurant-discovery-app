'use client';

import Link from 'next/link';
import type {
  RestaurantDetailResponse,
  RestaurantLocation,
} from '@repo/contracts';
import { useRestaurant } from '@/hooks/use-restaurant';
import { formatPricePerPerson, formatTimeOfDay, initials } from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { ClaimLink } from '@/components/claims/claim-link';
import { CheckIcon, StarIcon } from './icons';
import { LoadError } from './load-error';
import { PhotoPlaceholder } from './photo-placeholder';

const WRAP = 'mx-auto w-full max-w-[1240px] px-4 min-[721px]:px-8';

// The restaurant page, as in design Option A screen 4 ("Restaurant page")
export function RestaurantView({ id }: { id: string }) {
  const { data, error, isLoading, mutate } = useRestaurant(id);

  if (error && !data) {
    return (
      <main className={`${WRAP} pt-5 pb-20`}>
        <LoadError error={error} what="restaurant" onRetry={() => mutate()} />
      </main>
    );
  }

  return (
    <div className="pb-20">
      {/* No photos in the catalogue yet: the design's empty photo state */}
      <PhotoPlaceholder className="h-[280px]" />
      {isLoading || !data ? (
        <RestaurantSkeleton />
      ) : (
        <Restaurant restaurant={data} />
      )}
    </div>
  );
}

function Restaurant({ restaurant }: { restaurant: RestaurantDetailResponse }) {
  const prices = restaurant.branches
    .map((branch) => branch.avgPricePerPerson)
    .filter((price): price is number => price !== null);
  const price = prices.length
    ? formatPricePerPerson(Math.min(...prices), Math.max(...prices))
    : null;
  const count = restaurant.branches.length;

  return (
    <main className={`${WRAP} flex flex-col gap-12`}>
      <section className="relative -mt-16 flex flex-wrap items-end gap-7">
        {/* No logos yet: the restaurant's initials, as the design draws them */}
        <span
          role="img"
          aria-label={`${restaurant.name} logo`}
          className="inline-flex size-32 flex-none items-center justify-center rounded-[32px] border-[6px] border-cream bg-terracotta font-display text-[44px] font-extrabold tracking-[-0.04em] text-white"
        >
          {initials(restaurant.name)}
        </span>
        <div className="flex flex-[1_1_420px] flex-col gap-3 pb-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[clamp(36px,5vw,56px)] leading-none font-bold tracking-[-0.02em]">
              {restaurant.name}
            </h1>
            {restaurant.claimed ? (
              <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-[#E6EEDD] px-2.5 text-[13px] font-medium whitespace-nowrap text-[#2C4A20]">
                <CheckIcon size={14} />
                Run by the owner
              </span>
            ) : (
              <span
                title="Imported from public data. No owner manages this listing yet."
                className="inline-flex h-6 items-center rounded-full border border-dashed border-[#A89887] px-2.5 text-xs font-semibold tracking-[0.02em] whitespace-nowrap text-ink-muted"
              >
                Unclaimed
              </span>
            )}
          </div>
          <p className="flex flex-wrap items-center gap-y-1 text-[15px] text-ink-muted [&>span+span]:before:mx-[7px] [&>span+span]:before:text-[#a89887] [&>span+span]:before:content-['·']">
            <span>{restaurant.cuisine.name}</span>
            {price && <span>{price}</span>}
            <span>
              {count} {count === 1 ? 'location' : 'locations'}
            </span>
          </p>
        </div>
      </section>

      <section className="flex flex-wrap gap-10">
        {restaurant.description && (
          <p className="max-w-[68ch] min-w-0 flex-[2_1_480px] text-lg leading-[1.6] wrap-break-word whitespace-pre-line text-[#3A2A1C]">
            {restaurant.description}
          </p>
        )}
        <div className="flex flex-[1_1_260px] flex-col gap-2.5 text-[15px]">
          <span className="text-[13px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
            Ratings are per location
          </span>
          <p className="leading-normal text-ink-muted">
            Each branch is reviewed on its own, so you know what to expect from
            the one you visit.
          </p>
          {!restaurant.claimed && (
            <ClaimLink
              restaurantId={restaurant.id}
              className="mt-2 leading-normal text-ink-muted"
            />
          )}
        </div>
      </section>

      <section aria-labelledby="locations" className="flex flex-col gap-5">
        <h2
          id="locations"
          className="font-display text-[32px] font-bold tracking-[-0.02em]"
        >
          Locations
        </h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(340px,100%),1fr))] gap-6">
          {restaurant.branches.map((branch) => (
            <LocationCard key={branch.id} branch={branch} />
          ))}
        </div>
      </section>
    </main>
  );
}

function LocationCard({ branch }: { branch: RestaurantLocation }) {
  const price = formatPricePerPerson(branch.avgPricePerPerson);

  return (
    <article className="relative overflow-hidden rounded-[20px] border border-line bg-white has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2">
      <Link href={`/branches/${branch.id}`} className="group flex flex-col">
        <PhotoPlaceholder className="aspect-[16/10]" />
        <div className="flex flex-col gap-2.5 px-[22px] pt-5 pb-[22px]">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-display text-2xl font-bold tracking-[-0.02em] group-hover:text-terracotta">
              {branch.area.name}
            </h3>
            <span className="inline-flex items-center gap-[5px] text-sm font-semibold whitespace-nowrap">
              <StarIcon size={15} className="text-star" />
              {branch.ratingCount === 0 ? (
                'New'
              ) : (
                <>
                  {branch.ratingAvg?.toFixed(1)}{' '}
                  <span className="font-normal text-ink-muted">
                    ({branch.ratingCount})
                  </span>
                </>
              )}
            </span>
          </div>
          {/* Imported branches have no address: the name tells two in one area apart */}
          <p className="text-[15px] text-[#3A2A1C]">
            {branch.address ?? branch.name}
          </p>
          <p className="flex flex-wrap items-center gap-y-1 text-sm text-ink-muted [&>span+span]:before:mx-[7px] [&>span+span]:before:text-[#a89887] [&>span+span]:before:content-['·']">
            {/* No status without hours: unknown isn't closed */}
            {branch.hasHours &&
              (branch.openUntil === null ? (
                <span className="font-semibold text-terracotta-dark">
                  Closed now
                </span>
              ) : (
                <span className="font-semibold text-olive">
                  Open until {formatTimeOfDay(branch.openUntil)}
                </span>
              ))}
            {price && <span>{price}</span>}
          </p>
          {branch.tags.length > 0 && (
            <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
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
        </div>
      </Link>
      {/* The Save heart (Favourites, M3) goes here, top right */}
    </article>
  );
}

function RestaurantSkeleton() {
  return (
    <div aria-busy className={`${WRAP} flex flex-col gap-12`}>
      <div className="relative -mt-16 flex items-end gap-7">
        <Skeleton className="size-32 rounded-[32px] border-[6px] border-cream bg-sand" />
        <Skeleton className="h-12 w-64 bg-sand" />
      </div>
      <Skeleton className="h-24 bg-sand" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(340px,100%),1fr))] gap-6">
        <Skeleton className="h-96 rounded-[20px] bg-sand" />
        <Skeleton className="h-96 rounded-[20px] bg-sand" />
      </div>
    </div>
  );
}
