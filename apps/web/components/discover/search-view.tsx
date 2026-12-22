'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type {
  BranchSearchQuery,
  BranchSearchSort,
  CatalogueOptionsResponse,
} from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useBranchSearch } from '@/hooks/use-branch-search';
import { useCatalogueOptions } from '@/hooks/use-catalogue-options';
import { rememberSearch } from '@/hooks/use-last-search';
import {
  EMPTY_FILTERS,
  readFilters,
  toQueryString,
} from '@/lib/search-filters';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { BranchCard } from './branch-card';
import { SearchFilters } from './search-filters';

const SORT_LABELS: Record<BranchSearchSort, string> = {
  relevance: 'Best match',
  rating: 'Highest rated',
  reviews: 'Most reviewed',
  price: 'Lowest price',
};

// "Italian or French, up to $30 per person, quiet or cozy, open now": values
// within one filter are alternatives, the filters together all apply
function describeFilters(
  filters: BranchSearchQuery,
  options: CatalogueOptionsResponse | undefined,
): string {
  const nameOf = (list: { slug: string; name: string }[] = [], slug: string) =>
    list.find((item) => item.slug === slug)?.name ?? slug;
  const areas = options?.cities.flatMap((city) => city.areas);

  const anyOf = (names: string[]) => names.join(' or ');

  return [
    filters.q && `“${filters.q}”`,
    anyOf(
      (filters.cuisine ?? []).map((slug) => nameOf(options?.cuisines, slug)),
    ),
    filters.maxPrice && `up to $${filters.maxPrice} per person`,
    anyOf(
      (filters.tag ?? []).map((slug) =>
        nameOf(options?.tags, slug).toLowerCase(),
      ),
    ),
    filters.area?.length &&
      `in ${anyOf(filters.area.map((slug) => nameOf(areas, slug)))}`,
    filters.city && `in ${filters.city}`,
    filters.openNow && 'open now',
  ]
    .filter(Boolean)
    .join(', ');
}

export function SearchView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = useMemo(
    () => readFilters(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );
  const { data, error, isLoading, isValidating, mutate } =
    useBranchSearch(filters);
  // For "Back to results" on the branch pages
  const searchUrl = `/search${searchParams.size ? `?${searchParams.toString()}` : ''}`;
  useEffect(() => rememberSearch(searchUrl), [searchUrl]);
  const {
    data: options,
    error: optionsError,
    mutate: retryOptions,
  } = useCatalogueOptions();
  const { isAuthenticated, isLoading: isUserLoading } = useUser({
    redirectOnUnauthenticated: false,
  });

  const go = (next: BranchSearchQuery, mode: 'push' | 'replace') => {
    const queryString = toQueryString(next);
    const url = queryString ? `/search?${queryString}` : '/search';
    if (mode === 'push') {
      router.push(url);
    } else {
      router.replace(url, { scroll: false });
    }
  };
  // Any filter change starts again from page 1
  const setFilters = (patch: Partial<BranchSearchQuery>) =>
    go({ ...filters, ...patch, page: 1 }, 'replace');
  const clearFilters = () => go(EMPTY_FILTERS, 'replace');
  const setPage = (page: number) => go({ ...filters, page }, 'push');

  const sort: BranchSearchSort =
    filters.sort ?? (filters.q ? 'relevance' : 'rating');
  const sortOptions = (Object.keys(SORT_LABELS) as BranchSearchSort[]).filter(
    (option) => option !== 'relevance' || filters.q,
  );
  const summary = describeFilters(filters, options);
  const pageCount = data ? Math.ceil(data.total / data.pageSize) : 0;

  return (
    <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-5 px-4 pt-7 pb-20 md:px-8">
      {!isUserLoading && !isAuthenticated && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-cream-deep px-5 py-4">
          <p className="text-[15px] text-[#3a2a1c]">
            <strong>Know what you want?</strong> Sign in to describe it in your
            own words and get the 5 best matches, each with a reason.
          </p>
          <Link
            href="/login"
            className="inline-flex min-h-10 items-center rounded-full bg-terracotta px-5 text-[15px] font-semibold text-white hover:bg-terracotta-dark"
          >
            Sign in
          </Link>
        </div>
      )}

      {optionsError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-5 py-3"
        >
          <p className="text-sm font-semibold">
            We couldn’t load the filter lists.
          </p>
          <Button variant="outline" size="sm" onClick={() => retryOptions()}>
            Try again
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-start gap-7">
        <SearchFilters
          filters={filters}
          options={options}
          areaCounts={data?.areaCounts}
          onChange={setFilters}
          onClear={clearFilters}
        />

        <section
          aria-label="Results"
          className="flex min-w-0 flex-[999_1_560px] flex-col gap-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-[28px] leading-tight font-bold tracking-[-0.02em]">
              {data ? (
                <>
                  {data.total} {data.total === 1 ? 'place' : 'places'}
                  {summary && (
                    <span className="text-lg font-medium text-ink-muted">
                      {' '}
                      · {summary}
                    </span>
                  )}
                </>
              ) : (
                'Restaurants'
              )}
            </h1>
            <label className="flex items-center gap-2 text-sm text-ink-muted">
              Sort
              <Select
                value={sort}
                onValueChange={(value) =>
                  setFilters({ sort: value as BranchSearchSort })
                }
              >
                <SelectTrigger className="h-10 w-auto rounded-xl bg-white text-ink">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sortOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {SORT_LABELS[option]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>

          {error && data && (
            // SWR keeps the last results on screen when the new search fails
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-5 py-3"
            >
              <p className="text-sm font-semibold">
                We couldn’t update the results. These are from your last search.
              </p>
              <Button variant="outline" size="sm" onClick={() => mutate()}>
                Try again
              </Button>
            </div>
          )}

          {error && !data ? (
            <div className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-white p-6">
              <p className="font-semibold">We couldn’t load restaurants.</p>
              <Button variant="outline" onClick={() => mutate()}>
                Try again
              </Button>
            </div>
          ) : isLoading && !data ? (
            Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-40 rounded-[20px] bg-sand" />
            ))
          ) : data && data.items.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-white p-6">
              <p className="font-semibold">
                {data.total === 0
                  ? 'No places match these filters.'
                  : 'This page is empty.'}
              </p>
              <p className="text-sm text-ink-muted">
                Try removing a filter or searching for another word.
              </p>
              <Button
                variant="outline"
                onClick={data.total === 0 ? clearFilters : () => setPage(1)}
              >
                {data.total === 0 ? 'Clear all filters' : 'Back to page 1'}
              </Button>
            </div>
          ) : (
            <div
              className={cn(
                'flex flex-col gap-3.5 transition-opacity',
                isValidating && 'opacity-60',
              )}
              aria-busy={isValidating}
            >
              {data?.items.map((branch) => (
                <BranchCard
                  key={branch.id}
                  branch={branch}
                  highlightTags={filters.tag}
                />
              ))}
            </div>
          )}

          {pageCount > 1 && (
            <nav
              aria-label="Pages"
              className="flex items-center justify-between gap-3 pt-2"
            >
              <Button
                variant="outline"
                className="rounded-full"
                disabled={filters.page <= 1}
                onClick={() => setPage(filters.page - 1)}
              >
                Previous
              </Button>
              <span className="text-sm text-ink-muted">
                Page {filters.page} of {pageCount}
              </span>
              <Button
                variant="outline"
                className="rounded-full"
                disabled={filters.page >= pageCount}
                onClick={() => setPage(filters.page + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </section>
      </div>
    </main>
  );
}
