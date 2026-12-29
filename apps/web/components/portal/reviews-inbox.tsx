'use client';

import { useRef, useState } from 'react';
import type {
  PortalReview,
  PortalReviewListResponse,
  PortalReviewReplyRequest,
  PortalReviewReplyUpdateRequest,
  PortalReviewReplyVersion,
  PortalReviewStatus,
} from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { usePortalContext } from '@/hooks/use-portal';
import { usePortalBranches } from '@/hooks/use-portal-branches';
import { usePortalReviews, useReplyActions } from '@/hooks/use-portal-reviews';
import { ApiError } from '@/lib/api';
import { formatDate, formatDay } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Pager, useLastPage } from '@/components/admin/admin-ui';
import { LoadError } from '@/components/discover/load-error';
import { PickMenu } from '@/components/discover/pick-menu';
import { SITE_NAME } from '@/components/discover/site-header';
import { RatingBadge } from '@/components/reviews/rating-badge';
import { ReviewReplyBox } from '@/components/reviews/review-reply';
import { ScoreChips } from '@/components/reviews/score-chips';
import { branchOptions } from './add-manager-form';
import { ConfirmDialog } from './confirm-dialog';
import { toast } from './portal-toast';
import { PortalHeader, PortalNotice, SECONDARY_BUTTON } from './portal-ui';
import { ReplyForm } from './reply-form';

// The design's third tab, Reported, comes with "Report and moderation" (Dev 2)
const TABS: {
  status: PortalReviewStatus;
  label: string;
  count: keyof PortalReviewListResponse['counts'];
}[] = [
  { status: 'NEEDS_REPLY', label: 'Needs reply', count: 'needsReply' },
  { status: 'REPLIED', label: 'Replied', count: 'replied' },
];

const ALL_BRANCHES = 'ALL';

type Reply = NonNullable<PortalReview['reply']>;

const authorOf = (review: PortalReview) => review.authorName ?? 'Former diner';

// The version of a reply the user saw: its edit or delete is refused if someone
// else has changed it since
const versionOf = ({ updatedAt }: Reply): PortalReviewReplyVersion => ({
  updatedAt: new Date(updatedAt).toISOString(),
});

// Gives `element` the keyboard focus once the control that had it is gone, such
// as a form that was sent. Someone already typing in another form keeps it.
function catchFocus(element: HTMLElement | null, options?: FocusOptions) {
  if (document.activeElement === document.body) element?.focus(options);
}

// "Reviews", design Option A: what diners wrote, and the restaurant's one
// public reply to each. An owner sees every branch, a manager their own.
export function ReviewsInbox() {
  const { user } = useUser();
  // The key gives another account its own inbox, from page 1
  return user ? <Inbox key={user.id} userId={user.id} /> : null;
}

function Inbox({ userId }: { userId: string }) {
  const portal = usePortalContext();
  const branches =
    usePortalBranches().data?.items.filter((item) => !item.archived) ?? [];
  const [status, setStatus] = useState<PortalReviewStatus>('NEEDS_REPLY');
  const [branchId, setBranchId] = useState(ALL_BRANCHES);
  const [page, setPage] = useState(1);
  // The picked branch, or none once someone archives it
  const branch = branches.find(({ id }) => id === branchId);
  const { list, latest, error, retry } = usePortalReviews(userId, {
    status,
    branchId: branch?.id,
    page,
  });
  // The tabs and the pager keep the previous numbers while a list loads, but
  // not once it failed: they would be another tab's or branch's
  const totals = error ? list : latest;
  const pages = useLastPage(totals, !list, page, setPage);
  const actions = useReplyActions();
  // Unfinished replies by review, so a look at another tab doesn't lose one
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // The reply to delete, as it was when Delete was clicked
  const [deleting, setDeleting] = useState<{
    review: PortalReview;
    reply: Reply;
  } | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement>(null); // The Delete button of the dialog

  const setDraft = (review: PortalReview, text: string) =>
    setDrafts((all) => ({ ...all, [review.id]: text }));
  // A review that changes tab takes the focused button with it, so the title
  // gets the keyboard focus, without scrolling away from the list
  const focusTitle = () => catchFocus(title.current, { preventScroll: true });

  const post = async (
    review: PortalReview,
    reply: PortalReviewReplyRequest,
  ) => {
    await actions.post(review, reply);
    setDraft(review, '');
    toast.success('Your reply is posted.');
    focusTitle();
  };

  const remove = async (review: PortalReview, seen: Reply) => {
    try {
      await actions.remove(review, versionOf(seen));
    } catch (error) {
      // Someone else changed or deleted it: show how it is now instead of asking
      if (error instanceof ApiError && [404, 409].includes(error.status)) {
        setDeleting(null);
      }
      throw error;
    }
    toast.success('The reply is deleted.');
  };

  return (
    <>
      <PortalHeader
        eyebrow={(portal.data?.branch ?? branch)?.name ?? 'All branches'}
        title="Reviews"
        titleRef={title}
      >
        {branches.length > 1 && (
          <div className="flex items-center gap-2 text-sm text-ink-muted">
            <span aria-hidden>Branch</span>
            <PickMenu
              label="Branch"
              value={branch?.id ?? ALL_BRANCHES}
              options={[
                { value: ALL_BRANCHES, label: 'All branches' },
                ...branchOptions(branches),
              ]}
              onChange={(next) => {
                setBranchId(next);
                setPage(1);
              }}
              className="min-h-11 w-56"
            />
          </div>
        )}
      </PortalHeader>

      <div
        role="group"
        aria-label="Filter reviews"
        className="inline-flex self-start rounded-full bg-[#EFE8DE] p-1"
      >
        {TABS.map((tab) => (
          <button
            key={tab.status}
            type="button"
            aria-pressed={tab.status === status}
            onClick={() => {
              setStatus(tab.status);
              setPage(1);
            }}
            className={cn(
              'min-h-9 rounded-full px-3.5 text-sm font-semibold',
              tab.status === status
                ? 'bg-white shadow-[0_1px_3px_rgba(35,26,20,0.12)]'
                : 'text-ink-muted hover:text-ink',
            )}
          >
            {tab.label}
            {totals && ` (${totals.counts[tab.count]})`}
          </button>
        ))}
      </div>
      <p className="text-[13px] text-ink-muted">
        Diners see your reply under the review, with your first name. Only{' '}
        {SITE_NAME} moderators can hide a review from public view.
      </p>

      {/* A list already on screen stays there when loading it again fails */}
      {error && <LoadError error={error} what="list" onRetry={retry} />}
      {!list ? (
        !error && <Skeleton aria-busy className="h-72 rounded-[20px] bg-sand" />
      ) : list.items.length === 0 ? (
        <PortalNotice
          title={
            status === 'REPLIED'
              ? 'No replies yet'
              : list.counts.replied > 0
                ? 'Every review has a reply'
                : 'No reviews yet'
          }
        />
      ) : (
        <ul className="flex flex-col gap-6">
          {list.items.map((review) => (
            <li key={review.id}>
              <InboxReview
                review={review}
                draft={drafts[review.id] ?? ''}
                onDraft={(text) => setDraft(review, text)}
                onPost={(reply) => post(review, reply)}
                onEdit={(reply) => actions.edit(review, reply)}
                onDelete={(reply, button) => {
                  opener.current = button;
                  setDeleting({ review, reply });
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {totals && (
        <Pager
          page={page}
          pages={pages}
          onPage={(next) => {
            setPage(next);
            title.current?.focus(); // Back to the top, where the page starts
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this reply?"
          description={`Diners stop seeing it at once, and the review by ${authorOf(deleting.review)} goes back to “Needs reply”.`}
          action="Delete reply"
          run={() => remove(deleting.review, deleting.reply)}
          onClose={() => setDeleting(null)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener.current?.isConnected) opener.current.focus();
            else focusTitle();
          }}
        />
      )}
    </>
  );
}

function InboxReview({
  review,
  draft,
  onDraft,
  onPost,
  onEdit,
  onDelete,
}: {
  review: PortalReview;
  draft: string;
  onDraft: (text: string) => void;
  onPost: (reply: PortalReviewReplyRequest) => Promise<void>;
  onEdit: (reply: PortalReviewReplyUpdateRequest) => Promise<void>;
  onDelete: (reply: Reply, button: HTMLElement) => void;
}) {
  const { reply } = review;
  // The reply as it was when Edit was clicked: a list that reloads meanwhile
  // must not make an outdated text look current. Undefined until then, and null
  // once the form closes, when the button takes the keyboard focus back.
  const [edited, setEdited] = useState<typeof reply>();
  const author = authorOf(review);

  const edit = async (changes: PortalReviewReplyRequest, seen: Reply) => {
    try {
      await onEdit({ ...changes, ...versionOf(seen) });
    } catch (error) {
      // Someone else changed it: show their version instead of the form
      if (error instanceof ApiError && error.status === 409) setEdited(null);
      throw error;
    }
    toast.success('Your reply is updated.');
    setEdited(null);
  };

  return (
    <article className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <RatingBadge role="img" aria-label={`${review.rating} out of 5`}>
          {review.rating.toFixed(1)}
        </RatingBadge>
        <h2 className="text-base leading-normal font-semibold">{author}</h2>
        <span className="rounded-xl bg-sand px-2.5 py-1 text-xs font-semibold text-[#4a3e35]">
          {review.branch.name}
        </span>
        <span className="text-[13px] text-ink-muted">
          {formatDay(review.createdAt)}
          {review.editedAt && ` · edited ${formatDate(review.editedAt)}`}
        </span>
      </div>
      <ScoreChips review={review} />
      <p className="text-[15px] leading-[1.55] wrap-anywhere whitespace-pre-line">
        {review.body}
      </p>

      {!reply ? (
        <ReplyForm
          reviewId={review.id}
          author={author}
          text={draft}
          onSave={onPost}
          onType={onDraft}
        />
      ) : edited ? (
        <ReplyForm
          isEdit
          reviewId={review.id}
          author={author}
          text={edited.body}
          onSave={(changes) => edit(changes, edited)}
          onCancel={() => setEdited(null)}
        />
      ) : (
        <>
          <ReviewReplyBox reply={reply} />
          <div className="flex items-center gap-4">
            <button
              type="button"
              ref={edited === null ? catchFocus : undefined}
              onClick={() => setEdited(reply)}
              aria-label={`Edit the reply to ${author}`}
              className={cn(SECONDARY_BUTTON, 'min-h-9 text-sm')}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={(event) => onDelete(reply, event.currentTarget)}
              aria-label={`Delete the reply to ${author}`}
              className="min-h-9 text-sm font-semibold text-terracotta-dark hover:underline"
            >
              Delete
            </button>
          </div>
        </>
      )}
      {/* "Report review" goes here ("Report and moderation", Dev 2) */}
    </article>
  );
}
