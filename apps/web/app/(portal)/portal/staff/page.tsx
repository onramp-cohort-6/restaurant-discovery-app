import type { Metadata } from 'next';
import { StaffPage } from '@/components/portal/staff-page';

export const metadata: Metadata = {
  title: 'Staff',
};

// Owner only: the restaurant's managers and their branches
export default function PortalStaffPage() {
  return <StaffPage />;
}
