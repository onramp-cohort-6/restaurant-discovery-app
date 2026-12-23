import type { Metadata } from 'next';
import { BranchesList } from '@/components/portal/branches-list';

export const metadata: Metadata = {
  title: 'Branches',
};

// Every branch for the owner; their own branch for a manager
export default function PortalBranchesPage() {
  return <BranchesList />;
}
