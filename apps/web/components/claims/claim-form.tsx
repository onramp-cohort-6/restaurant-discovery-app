'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSWRConfig } from 'swr';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import {
  claimCreateRequestSchema,
  type ClaimCreateRequest,
  type ClaimResponse,
} from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useMyClaims } from '@/hooks/use-my-claims';
import { useRestaurant } from '@/hooks/use-restaurant';
import { ApiError, apiPostForm } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { appendDocuments, DocumentPicker } from './document-picker';
import { ClaimNotice, describedBy, FieldRow, Section, WRAP } from './claim-ui';

const NO_DOCUMENT = 'Attach at least one registration document.';

// "Claim this business", design Option A. The API takes the business name,
// registration number, phone and documents; the design's role, business
// email and ambiance fields wait for the owner portal.
export function ClaimForm({ restaurantId }: { restaurantId: string }) {
  const session = useUser();
  const { user } = session;
  const isAdmin = user?.role === 'SUPER_ADMIN';
  // Owners and managers can't claim, so neither they nor admins need their claims
  const canClaim = !!user && !isAdmin && !user.membership;
  const restaurant = useRestaurant(restaurantId);
  const claims = useMyClaims(canClaim);
  // An approval creates the membership, so a claim approved since /auth/me
  // last answered means the session is stale: reload it
  const approved = claims.data?.items.find(
    (claim) => claim.status === 'APPROVED',
  );
  const { mutate: reloadUser } = session;
  useEffect(() => {
    if (approved) reloadUser();
  }, [approved, reloadUser]);

  if (restaurant.error && !restaurant.data) {
    return (
      <main className={`${WRAP} pt-8 pb-20`}>
        <LoadError
          error={restaurant.error}
          what="restaurant"
          onRetry={() => restaurant.mutate()}
        />
      </main>
    );
  }

  // A 401 is handled by useUser, which sends the visitor to sign in
  const failed =
    (session.error && !user && session.error.status !== 401
      ? { error: session.error, retry: session.mutate }
      : null) ??
    (claims.error && !claims.data
      ? { error: claims.error, retry: () => claims.mutate() }
      : null);
  if (failed) {
    return (
      <main className={`${WRAP} pt-8 pb-20`}>
        <LoadError error={failed.error} what="page" onRetry={failed.retry} />
      </main>
    );
  }

  if (!restaurant.data || !user || (canClaim && !claims.data)) {
    return (
      <main aria-busy className={`${WRAP} flex flex-col gap-5 pt-8 pb-20`}>
        <Skeleton className="h-5 w-40 bg-sand" />
        <Skeleton className="h-12 w-80 bg-sand" />
        <Skeleton className="h-80 rounded-[20px] bg-sand" />
      </main>
    );
  }

  const { name } = restaurant.data;
  const back = `/restaurants/${restaurantId}`;
  // The API allows one open claim per account, whatever the restaurant, and
  // none once the account belongs to a restaurant (owner or manager)
  const { membership } = user;
  const open = claims.data?.items.find(
    (claim) => claim.status === 'PENDING' || claim.status === 'NEEDS_INFO',
  );

  let blocked: React.ReactNode = null;
  if (isAdmin) {
    blocked = (
      <ClaimNotice title="Admins can't claim a restaurant">
        Claims are decided in the{' '}
        <Link href="/admin/claims" className="font-semibold underline">
          claims queue
        </Link>
        .
      </ClaimNotice>
    );
  } else if (membership) {
    blocked = (
      <ClaimNotice
        title={
          membership.role === 'OWNER'
            ? `You already own ${membership.restaurantName}`
            : `You already manage a branch of ${membership.restaurantName}`
        }
      >
        An account can belong to one restaurant only. To claim another, use a
        separate account.
      </ClaimNotice>
    );
  } else if (approved) {
    // Until /auth/me catches up with the approval
    blocked = (
      <ClaimNotice title={`You already own ${approved.restaurant.name}`}>
        An account can belong to one restaurant only. To claim another, use a
        separate account.
      </ClaimNotice>
    );
  } else if (open) {
    blocked = (
      <ClaimNotice
        title={
          open.restaurant.id === restaurantId
            ? 'You already claimed this restaurant'
            : `You have an open claim on ${open.restaurant.name}`
        }
      >
        {open.restaurant.id === restaurantId
          ? ''
          : 'You can send one claim at a time, so wait for its decision first. '}
        <Link href="/claims" className="font-semibold underline">
          See your claim
        </Link>{' '}
        to follow it or send more proof.
      </ClaimNotice>
    );
  } else if (restaurant.data.claimed) {
    blocked = (
      <ClaimNotice title={`${name} already has an owner`}>
        Once a restaurant is claimed, no new claims can be sent. If you think
        this is wrong, contact the Tawla team.
      </ClaimNotice>
    );
  }

  return (
    <main className={`${WRAP} flex flex-col gap-6 pt-8 pb-20`}>
      <Link
        href={back}
        className="self-start text-sm font-semibold text-terracotta underline underline-offset-2 hover:text-terracotta-dark"
      >
        ← Back to {name}
      </Link>
      <header className="flex flex-col gap-3">
        <span className="text-[13px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
          This is my business
        </span>
        <h1 className="font-display text-[clamp(32px,5vw,48px)] leading-none font-bold tracking-[-0.02em]">
          Claim {name}
        </h1>
        <p className="max-w-[62ch] leading-normal text-[#3A2A1C]">
          Tell us who you are and send proof that you own it. A Tawla admin
          checks every claim before you can manage the listing.
          {/* A notice below would only repeat it, and "own" doesn't fit a manager */}
          {!blocked && ' One account can own one restaurant.'}
        </p>
      </header>
      {blocked ?? <ClaimFormFields restaurantId={restaurantId} back={back} />}
    </main>
  );
}

function ClaimFormFields({
  restaurantId,
  back,
}: {
  restaurantId: string;
  back: string;
}) {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [files, setFiles] = useState<File[]>([]);
  const [filesError, setFilesError] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ClaimCreateRequest>({
    resolver: zodResolver(claimCreateRequestSchema),
    defaultValues: {
      restaurantId,
      businessName: '',
      registrationNumber: '',
      contactPhone: '',
    },
  });

  const onSubmit = async (data: ClaimCreateRequest) => {
    if (files.length === 0) {
      setFilesError(NO_DOCUMENT);
      return;
    }
    const body = new FormData();
    for (const [field, value] of Object.entries(data))
      body.append(field, value);
    try {
      await apiPostForm<ClaimResponse>('/claims', appendDocuments(body, files));
      await mutate('/claims/mine');
      toast.success('Claim sent. A Tawla admin will check it soon.');
      router.push('/claims');
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Something went wrong. Please try again.',
      );
    }
  };

  // Shown on a missing document too, so it isn't found only after the rest
  const submit = handleSubmit(onSubmit, () => {
    if (files.length === 0) setFilesError(NO_DOCUMENT);
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Section title="1 · Business details">
        <div className="grid gap-4 min-[721px]:grid-cols-2">
          <FieldRow
            id="businessName"
            label="Registered business name"
            error={errors.businessName?.message}
            className="min-[721px]:col-span-2"
          >
            <input
              id="businessName"
              autoComplete="organization"
              aria-invalid={!!errors.businessName}
              aria-describedby={describedBy(
                'businessName',
                errors.businessName,
              )}
              {...register('businessName')}
            />
          </FieldRow>
          <FieldRow
            id="registrationNumber"
            label="Commercial registration number"
            error={errors.registrationNumber?.message}
          >
            <input
              id="registrationNumber"
              aria-invalid={!!errors.registrationNumber}
              aria-describedby={describedBy(
                'registrationNumber',
                errors.registrationNumber,
              )}
              {...register('registrationNumber')}
            />
          </FieldRow>
          <FieldRow
            id="contactPhone"
            label="Business phone"
            error={errors.contactPhone?.message}
          >
            <input
              id="contactPhone"
              type="tel"
              autoComplete="tel"
              placeholder="+961 1 234 567"
              aria-invalid={!!errors.contactPhone}
              aria-describedby={describedBy(
                'contactPhone',
                errors.contactPhone,
              )}
              {...register('contactPhone')}
            />
          </FieldRow>
        </div>
      </Section>

      <Section title="2 · Proof of ownership">
        <DocumentPicker
          files={files}
          onChange={(next) => {
            setFiles(next);
            if (next.length) setFilesError(undefined);
          }}
          onProblem={(message) => toast.error(message)}
          error={filesError}
          disabled={isSubmitting}
        />
      </Section>

      <div className="flex justify-end gap-3">
        <Link
          href={back}
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-white px-5 text-[15px] font-semibold hover:bg-sand"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-terracotta px-5 text-[15px] font-semibold text-white hover:bg-terracotta-dark disabled:opacity-60"
        >
          {isSubmitting && <Loader2 className="size-4 animate-spin" />}
          Submit claim
        </button>
      </div>
    </form>
  );
}
