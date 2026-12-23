'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { ReviewEligibilityResponse } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useReviewActions, useReviewEligibility } from '@/hooks/use-reviews';
import { formatDate, formatDateTime } from '@/lib/format';
import { PhotoPlaceholder } from '@/components/discover/photo-placeholder';
import { Skeleton } from '@/components/ui/skeleton';
import { ReviewForm } from './review-form';
import { GHOST_BUTTON, PRIMARY_BUTTON } from './styles';

type ReviewedBranch = ReviewEligibilityResponse['branch'];

// Write a review of one branch, as in design Option A ("Write a review"). A
// diner who reviewed it in the last 7 days edits that review here instead. The
// page is reachable signed out, like the branch page that links to it.
export function WriteReviewView({ branchId }: { branchId: string }) {
  const router = useRouter();
  const { user, isLoading: isUserLoading } = useUser({
    redirectOnUnauthenticated: false,
  });
  const { data, error, mutate } = useReviewEligibility(
    user?.role === 'MEMBER' ? branchId : null,
  );
  const actions = useReviewActions();
  // Saved, and on the way back to the branch page
  const [isDone, setIsDone] = useState(false);

  const goToBranch = () => router.push(`/branches/${branchId}`);
  const finish = (message: string) => {
    setIsDone(true);
    toast.success(message);
    goToBranch();
  };

  if (isUserLoading || isDone) return <WriteReviewSkeleton />;

  if (!user) {
    return (
      <Message title="Sign in to write a review">
        <p>Reviews on Tawla come from signed-in diners.</p>
        <Link href="/login" className={PRIMARY_BUTTON}>
          Sign in
        </Link>
      </Message>
    );
  }
  if (user.role !== 'MEMBER') {
    return (
      <Message title="Admins don’t write reviews">
        <p>Use a diner account to review a place.</p>
      </Message>
    );
  }
  if (error && !data) {
    // A malformed ID answers 400, an unknown or closed branch 404
    const isMissing = error.status === 404 || error.status === 400;
    return isMissing ? (
      <Message title="We couldn’t find this place">
        <p>It may have closed, or the link may be wrong.</p>
        <Link href="/search" className={PRIMARY_BUTTON}>
          Browse restaurants
        </Link>
      </Message>
    ) : (
      <Message title="We couldn’t load this page">
        <button type="button" onClick={() => mutate()} className={GHOST_BUTTON}>
          Try again
        </button>
      </Message>
    );
  }
  if (!data) return <WriteReviewSkeleton />;

  const { branch, status, recentReview, nextReviewAt } = data;

  if (status === 'OWN_RESTAURANT') {
    return (
      <Message branch={branch} title="This is your own restaurant">
        <p>
          Owners and managers can’t review the restaurant they run. You can
          still review any other place.
        </p>
      </Message>
    );
  }

  if (status === 'TOO_SOON') {
    const again = nextReviewAt && (
      <>You can write a new one from {formatDateTime(nextReviewAt)}.</>
    );
    if (!recentReview || recentReview.hidden) {
      return (
        <Message branch={branch} title="You reviewed this place recently">
          <p>
            {recentReview
              ? 'A moderator hid that review, so it can’t be edited.'
              : 'You deleted that review.'}{' '}
            {again}
          </p>
        </Message>
      );
    }
    return (
      <Page>
        <BranchLink branch={branch} />
        <div className="flex flex-col gap-3.5">
          <Title>
            Edit your <Highlight>review</Highlight>
          </Title>
          <p className="text-[15px] text-ink-muted">
            You reviewed this place on {formatDate(recentReview.createdAt)}.{' '}
            {again}
          </p>
        </div>
        <ReviewForm
          key={recentReview.id}
          review={recentReview}
          onCancel={goToBranch}
          onSave={async (changes) => {
            await actions.update(recentReview, changes);
            finish('Your review is updated.');
          }}
        />
      </Page>
    );
  }

  return (
    <Page>
      <BranchLink branch={branch} />
      <Title>
        Rate your <Highlight>visit</Highlight>
      </Title>
      <ReviewForm
        note={`This review is for the ${branch.area.name} location only. Been back? You can review it again after 7 days.`}
        onCancel={goToBranch}
        onSave={async (review) => {
          await actions.create(branchId, review);
          finish('Your review is posted. Thank you!');
        }}
      />
    </Page>
  );
}

function Page({
  children,
  isLoading = false,
}: {
  children: ReactNode;
  isLoading?: boolean;
}) {
  return (
    <main
      aria-busy={isLoading}
      className="mx-auto flex w-full max-w-[820px] flex-col gap-7 px-4 pt-10 pb-20 min-[721px]:px-8"
    >
      {children}
    </main>
  );
}

function Title({ children }: { children: ReactNode }) {
  return (
    <h1 className="font-display text-[clamp(40px,5vw,64px)] leading-none font-extrabold tracking-[-0.03em]">
      {children}
    </h1>
  );
}

function Highlight({ children }: { children: ReactNode }) {
  return (
    <span className="bg-[#f6d9a8] box-decoration-clone px-[0.12em]">
      {children}
    </span>
  );
}

// The place being reviewed, and the way back to its page
function BranchLink({ branch }: { branch: ReviewedBranch }) {
  return (
    <Link
      href={`/branches/${branch.id}`}
      className="group flex items-center gap-3.5 rounded-[20px] border border-line bg-white p-2.5"
    >
      <PhotoPlaceholder className="size-16 flex-none rounded-[10px]" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[17px] leading-snug font-bold group-hover:text-terracotta">
          {branch.name}
        </span>
        <span className="text-sm text-ink-muted">
          {branch.address ?? branch.area.name}
        </span>
      </span>
    </Link>
  );
}

// Why there is no form
function Message({
  branch,
  title,
  children,
}: {
  branch?: ReviewedBranch;
  title: string;
  children: ReactNode;
}) {
  return (
    <Page>
      {branch && <BranchLink branch={branch} />}
      <div className="flex flex-col items-start gap-4 rounded-[20px] border border-line bg-white p-6 text-[15px] sm:p-7">
        <h1 className="font-display text-[28px] leading-tight font-bold tracking-[-0.02em]">
          {title}
        </h1>
        {children}
      </div>
    </Page>
  );
}

function WriteReviewSkeleton() {
  return (
    <Page isLoading>
      <Skeleton className="h-[86px] rounded-[20px] bg-sand" />
      <Skeleton className="h-14 w-2/3 bg-sand" />
      <Skeleton className="h-36 rounded-[20px] bg-sand" />
      <Skeleton className="h-72 rounded-[20px] bg-sand" />
    </Page>
  );
}
