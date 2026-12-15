import type { Metadata } from 'next';
import { RestaurantView } from '@/components/discover/restaurant-view';

export const metadata: Metadata = {
  title: 'Restaurant',
};

export default async function RestaurantPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RestaurantView id={id} />;
}
