import type { Metadata } from 'next';
import { RestaurantEditor } from '@/components/admin/restaurant-editor';

export const metadata: Metadata = {
  title: 'Edit restaurant',
};

// Any restaurant's settings and branches
export default async function AdminRestaurantPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RestaurantEditor id={id} />;
}
