'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { SiteLogo } from '@/components/discover/site-logo';
import { PRIMARY_BUTTON } from '@/components/reviews/styles';
import { useAuth, useUser } from '@/hooks/use-auth';
import { errorMessage } from '@/lib/api';
import { hasSkippedCuisines } from '@/lib/cuisines-skipped';

// Where an emailed link leads. It works while signed in too, and then switches
// to the link's account.
function VerifyContent() {
  const router = useRouter();
  const token = useSearchParams().get('token');
  const { user } = useUser({ redirectOnUnauthenticated: false });
  const { verifyMagicLink } = useAuth();
  const [failure, setFailure] = useState<string>();
  const verifiedToken = useRef<string | null>(null);

  useEffect(() => {
    // Links are single-use, and React Strict Mode runs effects twice in dev
    if (!token || verifiedToken.current === token) return;
    verifiedToken.current = token;

    const verify = async () => {
      setFailure(undefined);
      try {
        const me = await verifyMagicLink({ token });
        toast.success(me ? `Signed in as ${me.email}` : 'You’re signed in.');
        const offerCuisines = me?.needsCuisines && !hasSkippedCuisines(me.id);
        router.replace(offerCuisines ? '/welcome' : '/search');
      } catch (error) {
        setFailure(errorMessage(error));
      }
    };
    void verify();
  }, [token, verifyMagicLink, router]);

  const problem = token ? failure : 'This link is incomplete.';
  if (!problem) return <Verifying />;

  return (
    <div role="alert" className="flex flex-col items-center gap-3">
      <h1 className="font-display text-3xl font-bold tracking-[-0.02em]">
        This link didn’t work
      </h1>
      <p className="text-ink-muted">{problem}</p>
      {user ? (
        // An old link, opened by someone who is already in
        <>
          <p className="text-ink-muted">
            You’re still signed in as{' '}
            <strong className="break-words text-ink">{user.email}</strong>.
          </p>
          <Link href="/search" className={PRIMARY_BUTTON}>
            Continue
          </Link>
        </>
      ) : (
        <Link href="/login" className={PRIMARY_BUTTON}>
          Get a new link
        </Link>
      )}
    </div>
  );
}

function Verifying() {
  return (
    <div role="status" className="flex flex-col items-center gap-3">
      <Loader2 className="size-10 animate-spin text-terracotta" aria-hidden />
      <p className="text-lg font-semibold">Signing you in…</p>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-cream px-4 text-center text-ink">
      <SiteLogo />
      <Suspense fallback={<Verifying />}>
        <VerifyContent />
      </Suspense>
    </main>
  );
}
