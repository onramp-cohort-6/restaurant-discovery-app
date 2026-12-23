'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSWRConfig } from 'swr';
import { toast } from 'sonner';
import { FileText, Loader2 } from 'lucide-react';
import {
  claimDecisionRequestSchema,
  type AdminClaimResponse,
  type ClaimApproveRequest,
  type ClaimDecisionRequest,
  type ClaimDocumentUrlResponse,
  type ClaimStatus,
} from '@repo/contracts';
import { useAdminClaims } from '@/hooks/use-admin-claims';
import { ApiError, apiPost, fetcher } from '@/lib/api';
import { formatDate, formatFileSize } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { LoadError } from '@/components/discover/load-error';
import { describedBy, FieldRow } from '@/components/claims/claim-ui';

type Filter = ClaimStatus | 'ALL';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'PENDING', label: 'Waiting' },
  { value: 'NEEDS_INFO', label: 'More proof asked' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'ALL', label: 'All' },
];

const STATUS_BADGES: Record<ClaimStatus, { label: string; className: string }> =
  {
    PENDING: { label: 'Waiting', className: 'bg-[#FBEBD3] text-[#8A5A00]' },
    NEEDS_INFO: {
      label: 'More proof asked',
      className: 'bg-sand text-ink-muted',
    },
    APPROVED: { label: 'Approved', className: 'bg-[#E6EEDD] text-olive' },
    REJECTED: {
      label: 'Rejected',
      className: 'bg-terracotta-soft text-terracotta-dark',
    },
  };

const QUEUE_TITLE_ID = 'claims-queue-title';

// The reason dialog's form: the claim's version is added when it is sent
const reasonFormSchema = claimDecisionRequestSchema.omit({ updatedAt: true });
type ReasonForm = Omit<ClaimDecisionRequest, 'updatedAt'>;

// Every admin claims key: the queue's pages and the sidebar's count
const isClaimsKey = (key: unknown) =>
  typeof key === 'string' && key.startsWith('/admin/claims');

// "Admin · Claims queue", design Option A: claims grouped by restaurant, oldest
// first, so nobody waits behind newer claims
export function ClaimsQueue() {
  const [filter, setFilter] = useState<Filter>('PENDING');
  const [page, setPage] = useState(1);
  const status = filter === 'ALL' ? undefined : filter;
  const { data, error, mutate } = useAdminClaims({ status, page });

  const groups = groupByRestaurant(data?.items ?? []);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const label = FILTERS.find((f) => f.value === filter)?.label.toLowerCase();

  // A decision can empty the last page: move back to the new last one. Only
  // once this page has loaded: while it loads there's no total to go by
  useEffect(() => {
    if (data && page > pages) setPage(pages);
  }, [data, page, pages]);

  return (
    <>
      <header className="flex flex-col gap-2">
        <span className="text-[13px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
          {data
            ? `${data.total} ${filter === 'ALL' ? '' : `${label} `}${data.total === 1 ? 'claim' : 'claims'}`
            : ' '}
        </span>
        <h1
          id={QUEUE_TITLE_ID}
          tabIndex={-1}
          className="font-display text-[40px] leading-none font-bold tracking-[-0.02em] outline-none"
        >
          Claims queue
        </h1>
        <p className="max-w-[64ch] text-[15px] leading-normal text-ink-muted">
          Several people can claim the same unclaimed restaurant. Approve one
          and the others are rejected; once claimed, no new claims can be
          submitted.
        </p>
      </header>

      <div
        role="group"
        aria-label="Show claims"
        className="flex flex-wrap gap-2"
      >
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={filter === option.value}
            onClick={() => {
              setFilter(option.value);
              setPage(1);
            }}
            className="inline-flex min-h-9 items-center rounded-full border border-line-strong bg-white px-3.5 text-sm font-semibold hover:bg-sand aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
          >
            {option.label}
          </button>
        ))}
      </div>

      {error && !data ? (
        <LoadError error={error} what="queue" onRetry={() => mutate()} />
      ) : !data ? (
        <div aria-busy className="flex flex-col gap-4">
          <Skeleton className="h-48 rounded-[20px] bg-sand" />
          <Skeleton className="h-48 rounded-[20px] bg-sand" />
        </div>
      ) : groups.length === 0 ? (
        <p className="rounded-[20px] border border-line bg-white p-6 text-ink-muted">
          {filter === 'PENDING'
            ? 'No claims are waiting. Nice work.'
            : 'No claims here.'}
        </p>
      ) : (
        groups.map((group) => (
          <RestaurantGroup key={group.restaurant.id} claims={group.claims} />
        ))
      )}

      {data && pages > 1 && (
        <nav
          aria-label="Pages"
          className="flex items-center justify-between gap-3 text-sm"
        >
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            className="inline-flex min-h-10 items-center rounded-full border border-line-strong bg-white px-4 font-semibold hover:bg-sand disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-ink-muted">
            Page {page} of {pages}
          </span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
            className="inline-flex min-h-10 items-center rounded-full border border-line-strong bg-white px-4 font-semibold hover:bg-sand disabled:opacity-50"
          >
            Next
          </button>
        </nav>
      )}
    </>
  );
}

interface Group {
  restaurant: AdminClaimResponse['restaurant'];
  claims: AdminClaimResponse[];
}

// Keeps the API's order: a restaurant sits where its oldest claim does
function groupByRestaurant(claims: AdminClaimResponse[]): Group[] {
  const groups = new Map<string, Group>();
  for (const claim of claims) {
    const group = groups.get(claim.restaurant.id);
    if (group) group.claims.push(claim);
    else
      groups.set(claim.restaurant.id, {
        restaurant: claim.restaurant,
        claims: [claim],
      });
  }
  return [...groups.values()];
}

function RestaurantGroup({ claims }: { claims: AdminClaimResponse[] }) {
  const { restaurant } = claims[0]!;
  const open = claims.find(
    (claim) => claim.status === 'PENDING' || claim.status === 'NEEDS_INFO',
  );
  // Counts open claims on every page, not only the ones shown here
  const openCount = open ? open.competingClaims + 1 : 0;

  return (
    <section
      aria-labelledby={`restaurant-${restaurant.id}`}
      className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2
            id={`restaurant-${restaurant.id}`}
            className="font-display text-xl font-bold tracking-[-0.01em]"
          >
            <Link
              href={`/restaurants/${restaurant.id}`}
              className="hover:text-terracotta"
            >
              {restaurant.name}
            </Link>
          </h2>
          <p className="text-sm text-ink-muted">
            {restaurant.claimedAt
              ? `Claimed ${formatDate(restaurant.claimedAt)}`
              : 'Unclaimed'}
            {openCount > 0 &&
              ` · ${openCount} open ${openCount === 1 ? 'claim' : 'competing claims'}`}
          </p>
        </div>
        <span
          className={cn(
            'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold',
            restaurant.claimedAt
              ? 'bg-[#E6EEDD] text-olive'
              : 'bg-[#FBEBD3] text-[#8A5A00]',
          )}
        >
          {restaurant.claimedAt ? 'Claimed' : 'Open'}
        </span>
      </div>
      {claims.map((claim) => (
        <ClaimRow key={claim.id} claim={claim} />
      ))}
    </section>
  );
}

type Decision = 'approve' | 'reject' | 'request-info';

function ClaimRow({ claim }: { claim: AdminClaimResponse }) {
  const [decision, setDecision] = useState<Decision | null>(null);
  // A cancelled dialog gives focus back to the button that opened it. After a
  // decision the queue reloads and can remove this row a moment later, so the
  // queue's heading takes focus instead
  const opener = useRef<HTMLButtonElement | null>(null);
  const decided = useRef(false);
  const open =
    (next: Decision) => (event: React.MouseEvent<HTMLButtonElement>) => {
      opener.current = event.currentTarget;
      setDecision(next);
    };
  const returnFocus = (event: Event) => {
    event.preventDefault();
    if (!decided.current && opener.current?.isConnected) {
      opener.current.focus();
    } else {
      document.getElementById(QUEUE_TITLE_ID)?.focus();
    }
    decided.current = false;
  };
  const badge = STATUS_BADGES[claim.status];
  const isOpen = claim.status === 'PENDING' || claim.status === 'NEEDS_INFO';

  return (
    <article className="flex flex-wrap items-start gap-4 rounded-2xl border border-line p-4">
      <div className="flex min-w-[240px] flex-1 flex-col gap-1 text-sm">
        <p className="text-[15px]">
          <strong>{claim.claimant.name}</strong>{' '}
          <span className="text-ink-muted">
            · submitted {formatDate(claim.createdAt)}
          </span>{' '}
          <span
            className={cn(
              'ml-1 inline-flex h-5 items-center rounded-full px-2 text-[11px] font-semibold',
              badge.className,
            )}
          >
            {badge.label}
          </span>
        </p>
        <p>
          {claim.businessName} · reg. {claim.registrationNumber}
        </p>
        <p className="text-ink-muted">
          <a href={`mailto:${claim.claimant.email}`} className="underline">
            {claim.claimant.email}
          </a>{' '}
          · {claim.contactPhone}
        </p>
        <ul className="mt-1 flex flex-col gap-1">
          {claim.documents.map((document) => (
            <li key={document.id}>
              <DocumentLink claimId={claim.id} document={document} />
            </li>
          ))}
        </ul>
        {claim.decisionReason && (
          <p className="mt-1 rounded-xl bg-sand px-3 py-2 whitespace-pre-line">
            <strong>
              {claim.status === 'REJECTED'
                ? 'Reason given: '
                : claim.status === 'NEEDS_INFO'
                  ? 'Asked for: '
                  : 'Earlier request: '}
            </strong>
            {claim.decisionReason}
          </p>
        )}
      </div>

      {isOpen && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={open('approve')}
            className="inline-flex min-h-9 items-center rounded-full bg-terracotta px-4 text-sm font-semibold text-white hover:bg-terracotta-dark"
          >
            Approve
          </button>
          {claim.status === 'PENDING' && (
            <button
              type="button"
              onClick={open('request-info')}
              className="inline-flex min-h-9 items-center rounded-full border border-line-strong bg-white px-4 text-sm font-semibold hover:bg-sand"
            >
              Ask for more proof
            </button>
          )}
          <button
            type="button"
            onClick={open('reject')}
            className="inline-flex min-h-9 items-center px-2 text-sm font-semibold text-terracotta hover:text-terracotta-dark"
          >
            Reject…
          </button>
        </div>
      )}

      {decision === 'approve' && (
        <ApproveDialog
          claim={claim}
          onClose={() => setDecision(null)}
          onCloseAutoFocus={returnFocus}
          onDecided={() => (decided.current = true)}
        />
      )}
      {(decision === 'reject' || decision === 'request-info') && (
        <ReasonDialog
          claim={claim}
          decision={decision}
          onClose={() => setDecision(null)}
          onCloseAutoFocus={returnFocus}
          onDecided={() => (decided.current = true)}
        />
      )}
    </article>
  );
}

// Documents open through a short-lived link only admins can get
function DocumentLink({
  claimId,
  document,
}: {
  claimId: string;
  document: AdminClaimResponse['documents'][number];
}) {
  const open = async () => {
    // Opened before the request, so the browser doesn't block it as a popup
    const tab = window.open('', '_blank');
    try {
      const { url } = await fetcher<ClaimDocumentUrlResponse>(
        `/admin/claims/${claimId}/documents/${document.id}/download-url`,
      );
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.href = url;
      }
    } catch (error) {
      tab?.close();
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Couldn't open the document. Please try again.",
      );
    }
  };

  return (
    <button
      type="button"
      onClick={open}
      className="inline-flex items-center gap-1.5 text-left font-medium text-terracotta underline underline-offset-2 hover:text-terracotta-dark"
    >
      <FileText className="size-4 flex-none" aria-hidden />
      {document.originalName}
      <span className="font-normal text-ink-muted no-underline">
        · {formatFileSize(document.sizeBytes)}
      </span>
    </button>
  );
}

function useDecide(
  claim: AdminClaimResponse,
  onClose: () => void,
  onDecided: () => void,
) {
  const { mutate } = useSWRConfig();
  // The claim as it was when the dialog opened, which is what the admin
  // reviewed. A refresh while the dialog stays open (after a failed attempt)
  // updates `claim`, but a retry still sends this version, so the API refuses
  // it if the claimant has changed the claim since.
  const [reviewed] = useState(() => new Date(claim.updatedAt).toISOString());
  return async (decision: Decision, form?: ReasonForm) => {
    try {
      const body: ClaimApproveRequest | ClaimDecisionRequest = {
        ...form,
        updatedAt: reviewed,
      };
      await apiPost<AdminClaimResponse>(
        `/admin/claims/${claim.id}/${decision}`,
        body,
      );
      toast.success(
        decision === 'approve'
          ? `${claim.claimant.name} now owns ${claim.restaurant.name}.`
          : decision === 'reject'
            ? 'Claim rejected. The claimant can see your reason.'
            : 'Asked for more proof. The claim waits for their documents.',
      );
      onDecided();
      onClose();
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Something went wrong. Please try again.',
      );
      // Someone else decided, or the claimant sent new documents: close, so
      // the admin checks the refreshed claim before deciding again
      if (error instanceof ApiError && error.status === 409) onClose();
    }
    // Refresh either way: a 409 means the claim changed
    await mutate(isClaimsKey);
  };
}

interface DialogProps {
  claim: AdminClaimResponse;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  onDecided: () => void;
}

function ApproveDialog({
  claim,
  onClose,
  onCloseAutoFocus,
  onDecided,
}: DialogProps) {
  const decide = useDecide(claim, onClose, onDecided);
  const [busy, setBusy] = useState(false);
  const others = claim.competingClaims;

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Approve this claim?</DialogTitle>
          <DialogDescription>
            {claim.claimant.name} becomes the owner of {claim.restaurant.name}.{' '}
            Any other open claim on it is rejected when you approve
            {others > 0
              ? ` (${others} right now).`
              : ', though there are none right now.'}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="inline-flex min-h-10 items-center rounded-full border border-line-strong bg-white px-4 text-sm font-semibold hover:bg-sand"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await decide('approve');
              setBusy(false);
            }}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-terracotta px-4 text-sm font-semibold text-white hover:bg-terracotta-dark disabled:opacity-60"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            Approve
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Reject, or ask for more proof: either way the claimant reads the reason
function ReasonDialog({
  claim,
  decision,
  onClose,
  onCloseAutoFocus,
  onDecided,
}: DialogProps & { decision: 'reject' | 'request-info' }) {
  const decide = useDecide(claim, onClose, onDecided);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ReasonForm>({
    resolver: zodResolver(reasonFormSchema),
    defaultValues: { reason: '' },
  });
  const rejecting = decision === 'reject';

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <form
          onSubmit={handleSubmit((body) => decide(decision, body))}
          noValidate
          className="flex flex-col gap-4"
        >
          <DialogHeader>
            <DialogTitle>
              {rejecting ? 'Reject this claim?' : 'Ask for more proof'}
            </DialogTitle>
            <DialogDescription>
              {claim.claimant.name} sees this message on their claim
              {rejecting
                ? '. They can claim the restaurant again later.'
                : ', and the claim waits until they send a new document.'}
            </DialogDescription>
          </DialogHeader>
          <FieldRow
            id={`reason-${claim.id}`}
            label={rejecting ? 'Why it was rejected' : 'What proof is missing'}
            error={errors.reason?.message}
          >
            <textarea
              id={`reason-${claim.id}`}
              rows={4}
              aria-invalid={!!errors.reason}
              aria-describedby={describedBy(
                `reason-${claim.id}`,
                errors.reason,
              )}
              placeholder={
                rejecting
                  ? 'The document is for a different business.'
                  : 'Please send a registration document that shows the restaurant’s name.'
              }
              {...register('reason')}
            />
          </FieldRow>
          <DialogFooter>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="inline-flex min-h-10 items-center rounded-full border border-line-strong bg-white px-4 text-sm font-semibold hover:bg-sand"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-terracotta px-4 text-sm font-semibold text-white hover:bg-terracotta-dark disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              {rejecting ? 'Reject claim' : 'Send request'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
