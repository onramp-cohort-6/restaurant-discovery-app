import type { Metadata } from 'next';
import { NewBranch } from '@/components/portal/new-branch';

export const metadata: Metadata = {
  title: 'Add a branch',
};

// Owner only
export default function PortalNewBranchPage() {
  return <NewBranch />;
}
