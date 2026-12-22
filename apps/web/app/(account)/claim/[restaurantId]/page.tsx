import type { Metadata } from 'next';
import { ClaimForm } from '@/components/claims/claim-form';

export const metadata: Metadata = {
  title: 'Claim this business',
};

// "Claim this business": send proof of ownership for an unclaimed restaurant
export default async function ClaimPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  return <ClaimForm restaurantId={restaurantId} />;
}
