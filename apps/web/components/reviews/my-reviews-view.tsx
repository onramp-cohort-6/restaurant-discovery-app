'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import type { MeResponse, MyReview } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useMyReviews, useReviewActions } from '@/hooks/use-reviews';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { LoadError } from '@/components/discover/load-error';
import { PhotoPlaceholder } from '@/components/discover/photo-placeholder';
import { Skeleton } from '@/components/ui/skeleton';
import { DeleteReviewDialog } from './delete-review-dialog';
import { RatingBadge } from './rating-badge';
import { ReviewForm } from './review-form';
import { SCORES } from './scores';
import { GHOST_BUTTON, PRIMARY_BUTTON } from './styles';

const CARD = 'rounded-[20px] border border-line bg-white p-5';

// The diner's own reviews, with edit and delete, as in design Option A
export function MyReviewsView() {
  const { user, error, mutate } = useUser(); // Sends visitors to sign in

  if (user?.role === 'MEMBER') {
    // The key gives another account its own list, from page 1
    return <MyReviews key={user.id} user={user} />;
  }
  return (
    <Page>
      {user ? (
        <div className={cn(CARD, 'flex flex-col items-start gap-3')}>
          <p className="font-semibold">Admins don’t write reviews.</p>
          <p className="text-[15px] text-ink-muted">
            Use a diner account to review a place.
          </p>
        </div>
      ) : error && error.status !== 401 ? (
        <LoadError error={error} what="page" onRetry={() => mutate()} />
      ) : (
        <Skeleton className="h-44 rounded-[20px] bg-sand" />
      )}
    </Page>
  );
}

function MyReviews({ user }: { user: MeResponse }) {
  const [page, setPage] = useState(1);
  const { data, error, isValidating, mutate } = useMyReviews(user.id, page);
  const actions = useReviewActions();
  const [editingId, setEditingId] = useState<string | null>(null);
  const pageCount = data ? Math.ceil(data.total / data.pageSize) : 0;

  const goTo = (next: number) => {
    setEditingId(null);
    setPage(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <Page total={data?.total}>
      {error && (
        <div
          role="alert"
          className={cn(CARD, 'flex flex-col items-start gap-3')}
        >
          <p className="font-semibold">We couldn’t load your reviews.</p>
          <button
            type="button"
            onClick={() => mutate()}
            className={GHOST_BUTTON}
          >
            Try again
          </button>
        </div>
      )}

      {!data ? (
        !error && <Skeleton className="h-44 rounded-[20px] bg-sand" />
      ) : data.total === 0 ? (
        <div className={cn(CARD, 'flex flex-col items-start gap-3')}>
          <p className="font-semibold">You haven’t reviewed a place yet.</p>
          <p className="text-[15px] text-ink-muted">
            Open a place you’ve been to and tell other diners how it was.
          </p>
          <Link href="/search" className={PRIMARY_BUTTON}>
            Browse restaurants
          </Link>
        </div>
      ) : data.items.length === 0 ? (
        // The last review of this page was just deleted
        <div className={cn(CARD, 'flex flex-col items-start gap-3')}>
          <p className="font-semibold">This page is empty.</p>
          <button
            type="button"
            onClick={() => goTo(1)}
            className={GHOST_BUTTON}
          >
            Back to page 1
          </button>
        </div>
      ) : (
        <ul
          aria-busy={isValidating}
          className={cn(
            'flex flex-col gap-5 transition-opacity',
            isValidating && 'opacity-60',
          )}
        >
          {data.items.map((review) => (
            <li key={review.id} className={CARD}>
              {editingId === review.id ? (
                <div className="flex flex-col gap-5">
                  <h2 className="font-display text-2xl leading-tight font-bold tracking-[-0.02em]">
                    Edit your review of {review.branch.name}
                  </h2>
                  <ReviewForm
                    review={review}
                    onCancel={() => setEditingId(null)}
                    onSave={async (changes) => {
                      await actions.update(review, changes);
                      toast.success('Your review is updated.');
                      setEditingId(null);
                    }}
                  />
                </div>
              ) : (
                <ReviewCard
                  review={review}
                  isOwnRestaurant={
                    review.branch.restaurantId === user.membership?.restaurantId
                  }
                  onEdit={() => setEditingId(review.id)}
                  onDelete={actions.remove}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {pageCount > 1 && (
        <nav
          aria-label="Pages"
          className="flex items-center justify-between gap-3 pt-2"
        >
          <button
            type="button"
            className={GHOST_BUTTON}
            disabled={page <= 1}
            onClick={() => goTo(page - 1)}
          >
            Previous
          </button>
          <span className="text-sm text-ink-muted">
            Page {page} of {pageCount}
          </span>
          <button
            type="button"
            className={GHOST_BUTTON}
            disabled={page >= pageCount}
            onClick={() => goTo(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </Page>
  );
}

function Page({ total, children }: { total?: number; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[900px] flex-col gap-5 px-4 pt-10 pb-20 min-[721px]:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-[clamp(32px,5vw,48px)] leading-tight font-bold tracking-[-0.02em]">
          My reviews
        </h1>
        {total !== undefined && (
          <p className="text-ink-muted">
            {total} {total === 1 ? 'review' : 'reviews'}
          </p>
        )}
      </div>
      {children}
    </main>
  );
}

function ReviewCard({
  review,
  isOwnRestaurant,
  onEdit,
  onDelete,
}: {
  review: MyReview;
  isOwnRestaurant: boolean;
  onEdit: () => void;
  onDelete: (review: MyReview) => Promise<void>;
}) {
  const { branch } = review;
  const scores = SCORES.filter(({ field }) => review[field] !== null);

  return (
    <article className="flex flex-col gap-3">
      <div className="flex items-center gap-3.5">
        <PhotoPlaceholder className="size-14 flex-none rounded-xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="text-[17px] leading-snug font-bold">
            {branch.archived ? (
              <>
                {branch.name}{' '}
                <span className="text-[13px] font-medium text-ink-muted">
                  (closed)
                </span>
              </>
            ) : (
              <Link
                href={`/branches/${branch.id}`}
                className="hover:text-terracotta"
              >
                {branch.name}
              </Link>
            )}
          </h2>
          <p className="text-[13px] text-ink-muted">
            Reviewed {formatDate(review.createdAt)}
            {review.editedAt && ` · edited ${formatDate(review.editedAt)}`}
          </p>
        </div>
        <RatingBadge role="img" aria-label={`${review.rating} out of 5`}>
          {review.rating.toFixed(1)}
        </RatingBadge>
      </div>

      {scores.length > 0 && (
        <ul aria-label="Scores" className="flex flex-wrap gap-1.5">
          {scores.map(({ field, label }) => (
            <li
              key={field}
              className="inline-flex h-[26px] items-center rounded-full bg-sand px-2.5 text-[13px] font-medium whitespace-nowrap text-[#4a3e35]"
            >
              {label} {review[field]}
            </li>
          ))}
        </ul>
      )}

      {review.hidden && (
        <p className="rounded-[14px] bg-terracotta-soft px-4 py-3 text-sm">
          A moderator hid this review. Only you can see it, and it no longer
          counts towards the rating.
        </p>
      )}
      <p className="text-[15px] leading-[1.55] wrap-anywhere whitespace-pre-line">
        {review.body}
      </p>
      {/* The restaurant's reply goes here (Reviews inbox and replies, M2) */}

      {isOwnRestaurant ? (
        <p className="text-sm text-ink-muted">
          This is your own restaurant now, so you can’t edit or delete this
          review.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!review.hidden && (
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit your review of ${branch.name} from ${formatDate(review.createdAt)}`}
              className={cn(GHOST_BUTTON, 'min-h-10')}
            >
              Edit
            </button>
          )}
          <DeleteReviewDialog review={review} onDelete={onDelete} />
        </div>
      )}
    </article>
  );
}
