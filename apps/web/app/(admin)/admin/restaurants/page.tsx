import type { Metadata } from 'next';
import { RestaurantsPage } from '@/components/admin/restaurants-page';

export const metadata: Metadata = {
  title: 'Restaurants and owners',
};

// Find any restaurant, claimed or not
export default function AdminRestaurantsPage() {
  return <RestaurantsPage />;
}
