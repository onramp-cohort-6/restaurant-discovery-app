'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { FileText, Loader2, Upload } from 'lucide-react';
import type { ClaimDocumentsRequest, ClaimResponse } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useMyClaims } from '@/hooks/use-my-claims';
import { ApiError, apiPostForm } from '@/lib/api';
import { formatDate, formatFileSize } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { appendDocuments, DocumentPicker } from './document-picker';
import { ClaimNotice, WRAP } from './claim-ui';

// "Claim status", design Option A: each claim with its banner and timeline
export function MyClaimsView() {
  const session = useUser();
  const { user } = session;
  const isAdmin = user?.role === 'SUPER_ADMIN';
  const { data, error, mutate } = useMyClaims(!!user && !isAdmin);

  let content: React.ReactNode;
  if (isAdmin) {
    content = (
      <ClaimNotice title="Admins don't send claims">
        Claims are decided in the{' '}
        <Link href="/admin/claims" className="font-semibold underline">
          claims queue
        </Link>
        .
      </ClaimNotice>
    );
  } else if (session.error && !user && session.error.status !== 401) {
    // A 401 is handled by useUser, which sends the visitor to sign in
    content = (
      <LoadError
        error={session.error}
        what="page"
        onRetry={() => session.mutate()}
      />
    );
  } else if (error && !data) {
    content = <LoadError error={error} what="page" onRetry={() => mutate()} />;
  } else if (!data) {
    content = <Skeleton aria-busy className="h-72 rounded-[20px] bg-sand" />;
  } else if (data.items.length === 0) {
    content = (
      <ClaimNotice title="You haven't claimed a restaurant">
        Own a restaurant listed on Tawla? Open its page and choose{' '}
        <Link href="/search" className="font-semibold underline">
          This is my business
        </Link>
        .
      </ClaimNotice>
    );
  } else {
    content = data.items.map((claim) => (
      <ClaimCard
        key={claim.id}
        claim={claim}
        // After a refused upload, load the claim as it is now
        onStale={() => mutate()}
        // The API answers with the updated claim, so the page shows it without
        // waiting on another request that could fail
        onChange={(updated) =>
          mutate(
            (current) =>
              current && {
                items: current.items.map((item) =>
                  item.id === updated.id ? updated : item,
                ),
              },
            { revalidate: false },
          )
        }
      />
    ));
  }

  return (
    <main className={`${WRAP} flex flex-col gap-8 pt-8 pb-20`}>
      <h1 className="font-display text-[clamp(32px,5vw,48px)] leading-none font-bold tracking-[-0.02em]">
        Your claims
      </h1>
      {content}
    </main>
  );
}

interface ClaimChanges {
  onChange: (updated: ClaimResponse) => void;
  onStale: () => void;
}

function ClaimCard({
  claim,
  ...changes
}: { claim: ClaimResponse } & ClaimChanges) {
  return (
    <article
      aria-labelledby={`claim-${claim.id}`}
      className="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
          Your claim
        </span>
        <h2
          id={`claim-${claim.id}`}
          className="font-display text-[32px] leading-tight font-bold tracking-[-0.02em]"
        >
          <Link
            href={`/restaurants/${claim.restaurant.id}`}
            className="hover:text-terracotta"
          >
            {claim.restaurant.name}
          </Link>
        </h2>
      </div>
      <StatusBanner claim={claim} {...changes} />
      <Timeline claim={claim} />
      <SentDocuments claim={claim} />
    </article>
  );
}

function StatusBanner({
  claim,
  onChange,
  onStale,
}: { claim: ClaimResponse } & ClaimChanges) {
  switch (claim.status) {
    case 'PENDING':
      return (
        <Banner tone="neutral" label="Waiting for review">
          A Tawla admin will check your documents against the listing. You can
          come back here to see where it stands.
        </Banner>
      );
    case 'NEEDS_INFO':
      return (
        <Banner tone="warning" label="More proof needed">
          <Message reason={claim.decisionReason} />
          <MoreDocuments claim={claim} onSent={onChange} onStale={onStale} />
        </Banner>
      );
    case 'APPROVED':
      return (
        <Banner tone="success" label="Claim approved">
          You manage {claim.restaurant.name} now. The owner portal, where you
          edit the listing, is on its way.
        </Banner>
      );
    case 'REJECTED':
      return (
        <Banner tone="danger" label="Claim not approved">
          <Message reason={claim.decisionReason} />
          <p>
            If you have other proof, you can{' '}
            <Link
              href={`/claim/${claim.restaurant.id}`}
              className="font-semibold underline"
            >
              claim it again
            </Link>
            .
          </p>
        </Banner>
      );
  }
}

const TONES = {
  neutral: 'border-line bg-white',
  warning: 'border-[#EBCB95] bg-[#FBEBD3]',
  success: 'border-[#C9DABB] bg-[#E6EEDD]',
  danger: 'border-[#E8C4B6] bg-terracotta-soft',
};
const LABEL_TONES = {
  neutral: 'text-ink-muted',
  warning: 'text-[#8A5A00]',
  success: 'text-olive',
  danger: 'text-terracotta-dark',
};

function Banner({
  tone,
  label,
  children,
}: {
  tone: keyof typeof TONES;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col gap-2.5 rounded-[20px] border p-5 text-[15px] leading-normal',
        TONES[tone],
      )}
    >
      <span
        className={cn(
          'text-xs font-bold tracking-[0.04em] uppercase',
          LABEL_TONES[tone],
        )}
      >
        {label}
      </span>
      {children}
    </div>
  );
}

function Message({ reason }: { reason: string | null }) {
  if (!reason) return null;
  return (
    <p className="whitespace-pre-line">
      <strong>Message from the Tawla team:</strong> {reason}
    </p>
  );
}

// Answering "more proof needed": the API reopens the claim when files arrive.
// They answer the request on screen: if the admin has asked for something else
// since, the API refuses them and the page reloads the claim.
function MoreDocuments({
  claim,
  onSent,
  onStale,
}: {
  claim: ClaimResponse;
  onSent: (updated: ClaimResponse) => void;
  onStale: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  // The claim as it was when the form opened: the files answer that request,
  // even if the page refreshes the claim while the form is open
  const [seen, setSeen] = useState<ClaimDocumentsRequest | null>(null);

  if (!open || !seen) {
    return (
      <button
        type="button"
        onClick={() => {
          setSeen({ updatedAt: new Date(claim.updatedAt).toISOString() });
          setOpen(true);
        }}
        className="inline-flex min-h-10 items-center gap-2 self-start rounded-full bg-terracotta px-4 text-sm font-semibold text-white hover:bg-terracotta-dark"
      >
        <Upload className="size-4" aria-hidden />
        Upload another document
      </button>
    );
  }

  const send = async () => {
    setSending(true);
    try {
      const form = new FormData();
      form.append('updatedAt', seen.updatedAt);
      const updated = await apiPostForm<ClaimResponse>(
        `/claims/${claim.id}/documents`,
        appendDocuments(form, files),
      );
      toast.success('Documents sent. Your claim is back in the queue.');
      onSent(updated);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Something went wrong. Please try again.',
      );
      if (error instanceof ApiError && error.status === 409) {
        setOpen(false);
        setFiles([]);
        onStale();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-white p-4">
      <DocumentPicker
        files={files}
        onChange={setFiles}
        onProblem={(message) => toast.error(message)}
        disabled={sending}
      />
      <div className="flex justify-end gap-3">
        <button
          type="button"
          disabled={sending}
          onClick={() => {
            setOpen(false);
            setFiles([]);
          }}
          className="inline-flex min-h-10 items-center rounded-full border border-line-strong bg-white px-4 text-sm font-semibold hover:bg-sand"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={sending || files.length === 0}
          onClick={send}
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-terracotta px-4 text-sm font-semibold text-white hover:bg-terracotta-dark disabled:opacity-60"
        >
          {sending && <Loader2 className="size-4 animate-spin" />}
          Send documents
        </button>
      </div>
    </div>
  );
}

type StepState = 'done' | 'current' | 'todo' | 'failed';
interface Step {
  title: string;
  detail: string;
  state: StepState;
}

// The four steps of the design: submitted, under review, the decision, and
// managing the listing
function steps(claim: ClaimResponse): Step[] {
  const reviewed = claim.reviewedAt ? formatDate(claim.reviewedAt) : '';
  const count = claim.documents.length;
  const submitted: Step = {
    title: 'Claim submitted',
    detail: `${formatDate(claim.createdAt)} · business details and ${count} ${count === 1 ? 'document' : 'documents'}`,
    state: 'done',
  };
  const review: Step = {
    title: 'Under review by a Tawla admin',
    detail:
      claim.status === 'PENDING'
        ? 'Usually within a few days'
        : reviewed || 'Reviewed',
    state: claim.status === 'PENDING' ? 'current' : 'done',
  };
  const decision: Record<ClaimResponse['status'], Step> = {
    PENDING: { title: 'Decision', detail: 'After review', state: 'todo' },
    NEEDS_INFO: {
      title: 'More proof requested',
      detail: 'Waiting for your new document',
      state: 'current',
    },
    APPROVED: { title: 'Approved', detail: reviewed, state: 'done' },
    REJECTED: { title: 'Not approved', detail: reviewed, state: 'failed' },
  };
  const manage: Step = {
    title: 'You manage the listing',
    detail: claim.status === 'APPROVED' ? reviewed : 'After approval',
    state: claim.status === 'APPROVED' ? 'done' : 'todo',
  };
  return [submitted, review, decision[claim.status], manage];
}

const STEP_MARKS: Record<StepState, string> = {
  done: 'bg-olive text-white',
  current: 'border-2 border-terracotta text-terracotta',
  todo: 'border border-line-strong text-ink-muted',
  failed: 'bg-terracotta text-white',
};

function Timeline({ claim }: { claim: ClaimResponse }) {
  return (
    <ol
      aria-label="Claim progress"
      className="flex flex-col gap-4 rounded-[20px] border border-line bg-white p-5"
    >
      {steps(claim).map((step, index) => (
        <li
          key={step.title}
          aria-current={step.state === 'current' ? 'step' : undefined}
          className="flex items-start gap-3"
        >
          <span
            className={cn(
              'inline-flex size-6 flex-none items-center justify-center rounded-full text-xs font-bold',
              STEP_MARKS[step.state],
            )}
          >
            {index + 1}
          </span>
          <span className="flex flex-col">
            <span
              className={cn(
                'font-semibold',
                step.state === 'todo' && 'text-ink-muted',
              )}
            >
              {step.title}
            </span>
            {step.detail && (
              <span className="text-sm text-ink-muted">{step.detail}</span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

// What was sent, by name only: claimants can't download documents back
function SentDocuments({ claim }: { claim: ClaimResponse }) {
  return (
    <details className="text-sm text-ink-muted">
      <summary className="cursor-pointer font-semibold text-ink">
        What you sent
      </summary>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        <dt>Business name</dt>
        <dd className="text-ink">{claim.businessName}</dd>
        <dt>Registration number</dt>
        <dd className="text-ink">{claim.registrationNumber}</dd>
        <dt>Phone</dt>
        <dd className="text-ink">{claim.contactPhone}</dd>
      </dl>
      <ul className="mt-3 flex flex-col gap-1.5">
        {claim.documents.map((document) => (
          <li key={document.id} className="flex items-center gap-2">
            <FileText className="size-4 flex-none" aria-hidden />
            <span className="truncate text-ink">
              {document.originalName}
            </span>· {formatFileSize(document.sizeBytes)} ·{' '}
            {formatDate(document.createdAt)}
          </li>
        ))}
      </ul>
    </details>
  );
}
