'use client';

import { useState } from 'react';
import type { Review, ReviewSort } from '@repo/contracts';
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
import { StarIcon } from './icons';

const SORT_LABELS: Record<ReviewSort, string> = {
  recent: 'Most recent',
  highest: 'Highest rated',
  lowest: 'Lowest rated',
};

const GHOST_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line-strong bg-white px-5 text-[15px] font-semibold whitespace-nowrap text-ink hover:border-terracotta hover:text-terracotta disabled:opacity-60';

interface ReviewListProps {
  branchId: string;
  ratingAvg: number | null;
}

// The branch page's reviews: star distribution, then the reviews themselves.
// Writing, editing, reporting and the score breakdown belong to the reviews
// feature (Dev 2; see "Feature status" in CLAUDE.md).
export function ReviewList({ branchId, ratingAvg }: ReviewListProps) {
  const [sort, setSort] = useState<ReviewSort>('recent');
  const {
    reviews,
    total,
    starCounts,
    hasMore,
    error,
    isLoading,
    isLoadingMore,
    loadMore,
    retry,
  } = useBranchReviews(branchId, sort);

  return (
    <section aria-labelledby="reviews-heading" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="reviews-heading"
          className="font-display text-[28px] font-bold tracking-[-0.02em]"
        >
          Reviews{' '}
          <span className="text-[20px] font-medium text-ink-muted">
            {total}
          </span>
        </h2>
        {total > 1 && (
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            Sort
            <Select
              value={sort}
              onValueChange={(value) => setSort(value as ReviewSort)}
            >
              <SelectTrigger className="h-11 w-auto rounded-xl bg-white text-ink">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(SORT_LABELS) as ReviewSort[]).map((option) => (
                  <SelectItem key={option} value={option}>
                    {SORT_LABELS[option]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        )}
      </div>

      {error && reviews.length === 0 ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-white p-6"
        >
          <p className="font-semibold">We couldn’t load the reviews.</p>
          <Button variant="outline" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : isLoading ? (
        <Skeleton className="h-40 rounded-[20px] bg-sand" />
      ) : total === 0 ? (
        <p className="text-[15px] text-ink-muted">No reviews yet.</p>
      ) : (
        <>
          <StarDistribution ratingAvg={ratingAvg} starCounts={starCounts} />
          <div className="flex flex-col">
            {reviews.map((review) => (
              <ReviewItem key={review.id} review={review} />
            ))}
          </div>
          {/* A failed page or a failed change of order: both retry the same way */}
          {error ? (
            <div role="alert" className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-semibold">
                We couldn’t load the reviews.
              </p>
              <button type="button" className={GHOST_BUTTON} onClick={retry}>
                Try again
              </button>
            </div>
          ) : (
            hasMore && (
              <button
                type="button"
                className={`${GHOST_BUTTON} self-start`}
                onClick={loadMore}
                disabled={isLoadingMore}
              >
                {isLoadingMore ? 'Loading…' : 'Show more reviews'}
              </button>
            )
          )}
        </>
      )}
    </section>
  );
}

function StarDistribution({
  ratingAvg,
  starCounts,
}: {
  ratingAvg: number | null;
  starCounts: number[];
}) {
  const total = starCounts.reduce((sum, count) => sum + count, 0);
  const percent = (count: number) =>
    `${total ? Math.round((count / total) * 100) : 0}%`;

  return (
    <div className="flex flex-wrap items-center gap-8 rounded-[20px] border border-line bg-white px-6 py-5">
      <div className="flex flex-col gap-0.5">
        <span className="font-display text-5xl leading-none font-extrabold">
          {ratingAvg?.toFixed(1) ?? '–'}
        </span>
        <span className="text-[13px] text-ink-muted">out of 5</span>
      </div>
      <div className="flex flex-[1_1_260px] flex-col gap-1.5">
        {[5, 4, 3, 2, 1].map((stars) => {
          const share = percent(starCounts[stars - 1] ?? 0);
          return (
            <div
              key={stars}
              className="flex items-center gap-2.5 text-[13px] text-ink-muted"
            >
              <span className="w-11">{stars} star</span>
              <span className="block h-2 flex-1 overflow-hidden rounded-full bg-sand">
                <span
                  className="block h-full bg-star"
                  style={{ width: share }}
                />
              </span>
              <span className="w-9 text-right">{share}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ReviewItem({ review }: { review: Review }) {
  const name = review.authorName ?? 'Former diner';
  const count = review.authorReviewCount;

  return (
    <article className="flex flex-col gap-2.5 border-t border-line py-[22px]">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="inline-flex size-10 flex-none items-center justify-center rounded-full bg-[#E9D3B8] text-sm font-bold text-[#5A3322]"
        >
          {review.authorName ? initials(review.authorName) : '?'}
        </span>
        <div className="flex flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-semibold">{name}</span>
          <span className="text-[13px] text-ink-muted">
            {formatDate(review.createdAt)}
            {count !== null &&
              ` · ${count} ${count === 1 ? 'review' : 'reviews'}`}
          </span>
        </div>
        <span
          role="img"
          aria-label={`${review.rating} out of 5 stars`}
          className="inline-flex gap-0.5"
        >
          {[1, 2, 3, 4, 5].map((star) => (
            <StarIcon
              key={star}
              size={16}
              className={star <= review.rating ? 'text-star' : 'text-[#E0D6C8]'}
            />
          ))}
        </span>
      </div>
      <p className="max-w-[68ch] text-[15px] leading-[1.6] wrap-break-word whitespace-pre-line text-[#3A2A1C]">
        {review.body}
      </p>
      {review.reply && (
        <div className="flex max-w-[68ch] flex-col gap-1.5 rounded-[14px] bg-[#F6F1EA] px-4 py-3.5 text-sm leading-normal">
          <span className="text-[13px] font-semibold">
            Reply from {review.reply.authorName ?? 'the restaurant'} ·{' '}
            {formatDate(review.reply.createdAt)}
          </span>
          <span className="wrap-break-word whitespace-pre-line">
            {review.reply.body}
          </span>
        </div>
      )}
      {/* Dev 2's "Report and moderation" adds the Report button here */}
    </article>
  );
}
