import type { Metadata } from 'next';
import { BranchDetailView } from '@/components/discover/branch-detail-view';

export const metadata: Metadata = {
  title: 'Restaurant',
};

// The public branch page. Data loads on the client through SWR, like the
// browse page, so the title stays generic.
export default async function BranchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BranchDetailView id={id} />;
}
