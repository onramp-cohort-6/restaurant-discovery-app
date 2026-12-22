import type { Metadata } from 'next';
import { ClaimsQueue } from '@/components/admin/claims-queue';

export const metadata: Metadata = {
  title: 'Claims queue',
};

// Approve, reject, or ask for more proof on ownership claims
export default function AdminClaimsPage() {
  return <ClaimsQueue />;
}
