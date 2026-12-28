'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type {
  AiSearchFilters,
  AiSearchRequest,
  AiSearchResponse,
  AiSearchResult,
  CatalogueOptionsResponse,
} from '@repo/contracts';
import { useAiSearch, useAiSearchQuota } from '@/hooks/use-ai-search';
import { useUser } from '@/hooks/use-auth';
import { useCatalogueOptions } from '@/hooks/use-catalogue-options';
import { rememberSearch } from '@/hooks/use-last-search';
import {
  aiSearchUrl,
  editSearchUrl,
  nextStepUrl,
  readAiSearch,
  readDraft,
  undoUrl,
  withFilters,
  withFollowUp,
} from '@/lib/ai-search-url';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { AiResultCard } from './ai-result-card';
import { AiSearchChips, readFilterList } from './ai-search-chips';
import { AskBox, SearchesLeft } from './ask-box';
import { CheckIcon, PencilIcon } from './icons';
import { RefineBox } from './refine-box';

const EXAMPLES = [
  'Cozy Italian under $30',
  'Family-friendly Lebanese mezze',
  'A rooftop with live music',
  'Sushi that’s open now',
  'Quiet breakfast with Wi-Fi',
];
const GHOST_LINK =
  'inline-flex min-h-10 items-center justify-center rounded-full border border-line-strong bg-white px-5 text-[15px] font-semibold hover:border-ink';

// AI search for signed-in diners: the box of design Option A's Home (screen
// 1), then the results (screen 2) with its loading and "filter relaxed" states
export function AiSearchView() {
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const request = useMemo(
    () => readAiSearch(new URLSearchParams(search)),
    [search],
  );

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-4 pt-7 pb-16 min-[721px]:px-8">
      {request ? (
        <Search key={search} request={request} />
      ) : (
        <Ask draft={readDraft(new URLSearchParams(search))} />
      )}
    </main>
  );
}

function Ask({ draft }: { draft: string }) {
  const { data: quota } = useAiSearchQuota(true);

  return (
    <section className="mx-auto flex w-full max-w-[856px] flex-col items-center gap-7 pt-11 pb-10 text-center">
      <p className="text-[13px] font-semibold tracking-[.06em] text-ink-muted uppercase">
        Ask for it the way you’d ask a friend
      </p>
      <h1 className="font-display text-[clamp(40px,6vw,76px)] leading-[1.02] font-extrabold tracking-[-0.02em]">
        What are you in the mood for?
      </h1>
      {quota?.enabled === false ? (
        <div className="flex flex-col items-center gap-3">
          <p>AI search is turned off right now.</p>
          <Link href="/search" className={GHOST_LINK}>
            Browse with the filters
          </Link>
        </div>
      ) : (
        <>
          <AskBox key={draft} draft={draft} />
          <div className="flex max-w-[820px] flex-wrap justify-center gap-2.5">
            {EXAMPLES.map((example) => (
              <Link
                key={example}
                href={aiSearchUrl({ query: example })}
                prefetch={false}
                className="inline-flex min-h-10 items-center rounded-full border border-line-strong bg-white px-4 text-sm font-medium hover:border-ink"
              >
                {example}
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Search({ request }: { request: AiSearchRequest }) {
  const { user, error: userError, mutate: retryUser } = useUser();
  const { data, error, mutate } = useAiSearch(request, user?.id);
  // Without the account there is no search to wait for. A 401 goes to sign-in.
  const accountError = !user && userError?.status !== 401 && userError;
  // For "Back to results" on the branch pages
  useEffect(() => {
    if (user) rememberSearch(aiSearchUrl(request), user.id);
  }, [request, user]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[clamp(22px,3vw,30px)] leading-[1.2] font-bold tracking-[-0.02em] break-words">
          “{request.query}”
        </h1>
        <SearchesLeft className="ml-auto" />
        <Link
          href={editSearchUrl(request.query)}
          aria-label="Edit your search"
          className="inline-flex size-11 flex-none items-center justify-center rounded-full border border-line-strong bg-white hover:border-ink"
        >
          <PencilIcon size={18} />
        </Link>
      </div>
      {data ? (
        <Results request={request} data={data} />
      ) : error ? (
        <SearchError error={error} onRetry={() => mutate()} />
      ) : accountError ? (
        <SearchError error={accountError} onRetry={() => retryUser()} />
      ) : (
        <Loading />
      )}
    </>
  );
}

function averagePrice(items: AiSearchResult[]): number | undefined {
  const prices = items.flatMap(({ avgPricePerPerson }) =>
    avgPricePerPerson === null ? [] : [avgPricePerPerson],
  );
  const sum = prices.reduce((total, price) => total + price, 0);
  return Math.round(sum / prices.length) || undefined;
}

// How many filters a follow-up changed
function countChanges(before: AiSearchFilters, after: AiSearchFilters): number {
  const place = ({ area, city }: AiSearchFilters) => [[...area].sort(), city];
  const parts = (filters: AiSearchFilters) =>
    [
      [...filters.cuisine].sort(),
      place(filters),
      [...filters.tag].sort(),
      filters.maxPrice,
      filters.openNow,
    ].map((part) => JSON.stringify(part));
  const old = parts(before);
  return parts(after).filter((part, index) => part !== old[index]).length;
}

function Results({
  request,
  data,
}: {
  request: AiSearchRequest;
  data: AiSearchResponse;
}) {
  const router = useRouter();
  const { data: options } = useCatalogueOptions();
  const { data: quota } = useAiSearchQuota(true);
  const { items, filters, applied, relaxed } = data;
  const go = (next: AiSearchRequest) => router.push(nextStepUrl(request, next));
  const undo = () => router.push(undoUrl(request));

  return (
    <>
      <AiSearchChips
        filters={filters}
        applied={applied}
        options={options}
        onChange={(next) => go(withFilters(request, next))}
      />

      {request.refinement && request.filters && !relaxed && (
        <RefinedNotice
          refinement={request.refinement}
          changes={countChanges(request.filters, filters)}
          onUndo={undo}
        />
      )}

      {relaxed && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-[20px] border border-[#f0e2cb] bg-cream-deep px-5 py-[18px]"
        >
          <p className="text-[17px] leading-normal">
            <strong>
              No places match all of that, so I left out{' '}
              {describeLeftOut(data, options)}.
            </strong>{' '}
            Everything else in your search stayed the same.
          </p>
          <div className="flex flex-wrap gap-2">
            {request.refinement && (
              <button type="button" onClick={undo} className={GHOST_LINK}>
                Undo “{request.refinement}”
              </button>
            )}
            <Link href={editSearchUrl(request.query)} className={GHOST_LINK}>
              Edit my search
            </Link>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-white p-6">
          <p className="font-semibold">
            No places match, even with one filter left out.
          </p>
          <p className="text-sm text-ink-muted">
            Remove a filter above, or describe it another way.
          </p>
          <Link href="/search" className={GHOST_LINK}>
            Browse all restaurants
          </Link>
        </div>
      ) : (
        <p className="border-t border-line pt-4 text-[15px]">
          <strong>
            {items.length} {items.length === 1 ? 'place' : 'places'}
          </strong>{' '}
          <span className="text-ink-muted">
            · ranked by best match · prices are averages per person
          </span>
        </p>
      )}

      <div className="flex w-full max-w-[920px] flex-col gap-4">
        {items.map((branch, index) => (
          <AiResultCard
            key={branch.id}
            branch={branch}
            rank={index + 1}
            askedTags={filters.tag}
            maxPrice={filters.maxPrice}
          />
        ))}
        <RefineBox
          filters={filters}
          disabled={quota?.remainingToday === 0}
          // From what the results match: a filter left out would only leave
          // the follow-up with nothing again
          onRefine={(text) =>
            go(withFollowUp(request, applied, text, averagePrice(items)))
          }
        />
      </div>
    </>
  );
}

// “open now”, the $20 budget, “Quiet” and “Cozy”
function describeLeftOut(
  { filters, applied, relaxed }: AiSearchResponse,
  options: CatalogueOptionsResponse | undefined,
): string {
  if (relaxed === 'openNow') return '“open now”';
  if (relaxed === 'maxPrice') return `the $${filters.maxPrice} budget`;
  const names = readFilterList(filters, applied, options)
    .filter(({ leftOut }) => leftOut)
    .map(({ label }) => `“${label}”`);
  return names.join(' and ');
}

function RefinedNotice({
  refinement,
  changes,
  onUndo,
}: {
  refinement: string;
  changes: number;
  onUndo: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-[14px] bg-[#e6eedd] px-4 py-3 text-sm text-[#2c4a20]"
    >
      <CheckIcon size={18} />
      <span className="flex-1">
        <strong>Updated for “{refinement}”.</strong>{' '}
        {changes === 0
          ? 'No filter covers that, so I only used it to rank the results.'
          : changes === 1 && 'Your other filters are unchanged.'}
      </span>
      <button
        type="button"
        onClick={onUndo}
        className="min-h-9 px-3 font-semibold underline"
      >
        Undo
      </button>
    </div>
  );
}

function SearchError({
  error,
  onRetry,
}: {
  error: Error;
  onRetry: () => Promise<unknown>;
}) {
  const status = error instanceof ApiError ? error.status : null;
  const [isRetrying, setIsRetrying] = useState(false);

  // One retry at a time: each one can count towards the daily limit
  const retry = async () => {
    setIsRetrying(true);
    await onRetry();
    setIsRetrying(false);
  };

  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-white p-6"
    >
      <p className="font-semibold">
        {status === 429 || status === 503
          ? error.message
          : 'We couldn’t run this search. Check your connection and try again.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={retry}
          disabled={isRetrying}
          className="rounded-full"
        >
          {isRetrying ? 'Trying again…' : 'Try again'}
        </Button>
        <Link href="/search" className="px-3 py-2 text-sm font-semibold">
          Browse with the filters
        </Link>
      </div>
    </div>
  );
}

const SHIMMER =
  'animate-[shimmer_1.4s_ease-in-out_infinite] rounded-[10px] bg-[linear-gradient(90deg,#efe8de_0%,#f8f3ec_50%,#efe8de_100%)] bg-[length:200%_100%] motion-reduce:animate-none';

// The design ticks off steps as they finish. The API answers once, at the
// end, so the steps only say what is happening.
function Loading() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <div
        role="status"
        className="flex max-w-[640px] flex-col gap-3.5 rounded-[20px] border border-line bg-white px-[22px] py-5"
      >
        <p className="flex items-center gap-2.5 font-semibold">
          <span className="size-2.5 animate-pulse rounded-full bg-terracotta" />
          Finding places that fit…
        </p>
        <p className="text-[15px] text-[#3a2a1c]">
          Reading your request, checking every place against it, and writing why
          each one fits.
        </p>
      </div>
      <div
        aria-hidden
        className="flex max-w-[900px] flex-col gap-4 border-t border-line pt-5"
      >
        {[1, 2, 3].map((row) => (
          <div
            key={row}
            className="flex flex-wrap overflow-hidden rounded-[20px] border border-line bg-white"
          >
            <div
              className={`${SHIMMER} min-h-[200px] flex-[1_1_230px] rounded-none`}
            />
            <div className="flex flex-[999_1_300px] flex-col gap-3.5 p-[22px]">
              <div className={`${SHIMMER} h-[26px] w-[55%]`} />
              <div className={`${SHIMMER} h-4 w-2/5`} />
              <div className="flex gap-2">
                <div className={`${SHIMMER} h-[26px] w-[90px] rounded-full`} />
                <div className={`${SHIMMER} h-[26px] w-[110px] rounded-full`} />
                <div className={`${SHIMMER} h-[26px] w-20 rounded-full`} />
              </div>
              <div className={`${SHIMMER} h-[52px] w-full rounded-[14px]`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
