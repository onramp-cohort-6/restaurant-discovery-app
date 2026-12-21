import type { Metadata } from 'next';
import { RestaurantView } from '@/components/discover/restaurant-view';

export const metadata: Metadata = {
  title: 'Restaurant',
};

// The public restaurant page and its branches. Data loads on the client
// through SWR, like the browse page, so the title stays generic.
export default async function RestaurantPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RestaurantView id={id} />;
}
