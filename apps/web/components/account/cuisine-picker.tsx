'use client';

import { FAVOURITE_CUISINE_COUNT } from '@repo/contracts';
import { useCatalogueOptions } from '@/hooks/use-catalogue-options';
import { cn } from '@/lib/utils';
import { GHOST_BUTTON } from '@/components/reviews/styles';

// Restaurants we couldn't place: the API refuses it as a favourite
const OTHER_CUISINE_SLUG = 'other';

// Picks up to 3 favourite cuisines, by slug
export function CuisinePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: string[];
  onChange: (slugs: string[]) => void;
  disabled?: boolean;
}) {
  const { data, error, mutate } = useCatalogueOptions();
  const isFull = value.length >= FAVOURITE_CUISINE_COUNT;

  if (error && !data) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3">
        <p className="text-[15px]">We couldn’t load the cuisines.</p>
        <button
          type="button"
          onClick={() => void mutate()}
          className={GHOST_BUTTON}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <fieldset disabled={disabled} aria-busy={!data}>
      <legend className="sr-only">Cuisines</legend>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {!data &&
          Array.from({ length: 12 }, (_, index) => (
            <div
              key={index}
              className="min-h-14 animate-pulse rounded-2xl bg-sand"
            />
          ))}
        {data?.cuisines
          .filter(({ slug }) => slug !== OTHER_CUISINE_SLUG)
          .map(({ slug, name }) => {
            const isPicked = value.includes(slug);
            return (
              <button
                key={slug}
                type="button"
                aria-pressed={isPicked}
                // Take one off before adding a fourth
                disabled={isFull && !isPicked}
                onClick={() =>
                  onChange(
                    isPicked
                      ? value.filter((picked) => picked !== slug)
                      : [...value, slug],
                  )
                }
                className={cn(
                  'min-h-14 rounded-2xl border px-3 text-base font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-terracotta/40 disabled:opacity-50',
                  isPicked
                    ? 'border-terracotta bg-terracotta-soft text-terracotta-dark'
                    : 'border-line-strong bg-white enabled:hover:border-ink',
                )}
              >
                {name}
              </button>
            );
          })}
      </div>
    </fieldset>
  );
}
