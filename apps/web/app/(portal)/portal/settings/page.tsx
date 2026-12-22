import type { Metadata } from 'next';
import { RestaurantSettings } from '@/components/portal/restaurant-settings';

export const metadata: Metadata = {
  title: 'Restaurant settings',
};

// Owner only: the restaurant's name, logo, description and cuisine
export default function PortalSettingsPage() {
  return <RestaurantSettings />;
}
