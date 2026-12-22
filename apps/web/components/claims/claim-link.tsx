'use client';

import Link from 'next/link';
import { useUser } from '@/hooks/use-auth';

// "Is this your business?" on an unclaimed listing, as in design Option A
// ("Unclaimed listing" state). Admins decide claims and an owner's or manager's
// account already belongs to a restaurant, so none of them can send one.
export function ClaimLink({
  restaurantId,
  className,
}: {
  restaurantId: string;
  className?: string;
}) {
  const { user, isLoading } = useUser({ redirectOnUnauthenticated: false });
  // Hidden until we know who is signed in, so staff never see it flash
  if (isLoading || user?.role === 'SUPER_ADMIN' || user?.membership)
    return null;

  return (
    <p className={className ?? 'px-1 text-sm leading-normal text-ink-muted'}>
      Is this your business?{' '}
      <Link
        href={`/claim/${restaurantId}`}
        className="font-semibold text-terracotta underline underline-offset-2 hover:text-terracotta-dark"
      >
        This is my business
      </Link>
      . Claim it to add photos, fix your hours and reply to reviews.
    </p>
  );
}
