'use client';

import Link from 'next/link';
import { useUser } from '@/hooks/use-auth';
import { PRIMARY_BUTTON } from './styles';

// The branch page's "Write a review" button. The page behind it handles signing
// in and the 7-day limit. Admins don't write reviews and staff can't review
// their own restaurant, so neither sees it.
export function WriteReviewLink({
  branchId,
  restaurantId,
}: {
  branchId: string;
  restaurantId: string;
}) {
  const { user, isLoading } = useUser({ redirectOnUnauthenticated: false });
  if (
    isLoading ||
    user?.role === 'SUPER_ADMIN' ||
    user?.membership?.restaurantId === restaurantId
  ) {
    return null;
  }

  return (
    <Link href={`/branches/${branchId}/review`} className={PRIMARY_BUTTON}>
      Write a review
    </Link>
  );
}
