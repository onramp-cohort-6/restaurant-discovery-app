import type { Metadata } from 'next';
import { MyClaimsView } from '@/components/claims/my-claims-view';

export const metadata: Metadata = {
  title: 'My claims',
};

// "Claim status": where each of the member's claims stands
export default function ClaimsPage() {
  return <MyClaimsView />;
}
