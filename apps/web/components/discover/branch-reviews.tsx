'use client';

import { useState } from 'react';
import type { BranchReviewSort } from '@repo/contracts';
import { useBranchReviews } from '@/hooks/use-branch-reviews';
import { formatDate, initials } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Stars } from './stars';

const SORT_LABELS: Record<BranchReviewSort, string> = {
  recent: 'Most recent',
  highest: 'Highest rated',
  lowest: 'Lowest rated',
};

interface BranchReviewsProps {
  branchId: string;
  ratingAvg: number | null;
  restaurantName: string; // Replies come from the restaurant
}

export function BranchReviews({
  branchId,
  ratingAvg,
  restaurantName,
}: BranchReviewsProps) {
  const [sort, setSort] = useState<BranchReviewSort>('recent');
  const { data, error, size, setSize, isLoading, mutate } = useBranchReviews(
    branchId,
    sort,
  );

  const first = data?.[0];
  const total = first?.total ?? 0;
  const reviews = data?.flatMap((page) => page.items) ?? [];
  const isLoadingMore =
    isLoading || (size > 0 && data?.[size - 1] === undefined);

  return (
    <section
      aria-labelledby="reviews-heading"
      className="flex flex-col gap-5 rounded-[20px] border border-line bg-white p-5 md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="reviews-heading"
          className="font-display text-[22px] font-bold tracking-[-0.02em]"
        >
          Reviews{' '}
          {first && (
            <span className="text-base font-medium text-ink-muted">
              {total}
            </span>
          )}
        </h2>
        {total > 1 && (
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            Sort
            <Select
              value={sort}
              onValueChange={(value) => setSort(value as BranchReviewSort)}
            >
              <SelectTrigger className="h-10 w-auto rounded-xl bg-white text-ink">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(SORT_LABELS) as BranchReviewSort[]).map(
                  (option) => (
                    <SelectItem key={option} value={option}>
                      {SORT_LABELS[option]}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </label>
        )}
      </div>

      {error && !data ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm">We couldn’t load the reviews.</p>
          <Button variant="outline" onClick={() => mutate()}>
            Try again
          </Button>
        </div>
      ) : !first ? (
        <Skeleton className="h-32 rounded-2xl bg-sand" />
      ) : total === 0 ? (
        <p className="text-sm text-ink-muted">No reviews yet.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-6 rounded-2xl bg-cream p-4">
            <div className="flex flex-col">
              <span className="font-display text-[40px] leading-none font-bold">
                {ratingAvg?.toFixed(1) ?? '–'}
              </span>
              <span className="text-sm text-ink-muted">out of 5</span>
            </div>
            <ul
              aria-label="Ratings breakdown"
              className="flex min-w-[220px] flex-1 flex-col gap-1"
            >
              {first.distribution.map(({ rating, count }) => {
                const percent = Math.round((count / total) * 100);
                return (
                  <li
                    key={rating}
                    className="grid grid-cols-[52px_1fr_40px] items-center gap-2 text-sm text-ink-muted"
                  >
                    <span>{rating} star</span>
                    <span className="h-2 overflow-hidden rounded-full bg-sand">
                      <span
                        className="block h-full rounded-full bg-star"
                        style={{ width: `${percent}%` }}
                      />
                    </span>
                    <span className="text-right">{percent}%</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-col divide-y divide-line">
            {reviews.map((review) => (
              <article key={review.id} className="flex flex-col gap-2.5 py-4">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e9d3b8] text-sm font-bold text-[#5a3322]"
                  >
                    {initials(review.authorName)}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold">{review.authorName}</span>
                    <span className="text-sm text-ink-muted">
                      {formatDate(review.createdAt)}
                      {review.editedAt && ' · edited'}
                    </span>
                  </div>
                  <Stars rating={review.rating} />
                </div>
                <p className="text-[15px] leading-relaxed whitespace-pre-line">
                  {review.body}
                </p>
                {review.reply && (
                  <div className="ml-4 flex flex-col gap-1 rounded-xl border-l-4 border-terracotta bg-cream px-4 py-3 text-sm">
                    <span className="font-semibold">
                      Reply from {restaurantName} ·{' '}
                      <span className="font-normal text-ink-muted">
                        {formatDate(review.reply.createdAt)}
                      </span>
                    </span>
                    <span className="whitespace-pre-line">
                      {review.reply.body}
                    </span>
                  </div>
                )}
              </article>
            ))}
          </div>

          {reviews.length < total && (
            <Button
              variant="outline"
              className="self-start rounded-full border-line-strong font-semibold"
              disabled={isLoadingMore}
              onClick={() => setSize(size + 1)}
            >
              {isLoadingMore ? 'Loading…' : 'Show more reviews'}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
