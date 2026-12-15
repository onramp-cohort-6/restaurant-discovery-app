import type { Metadata } from 'next';
import { BranchView } from '@/components/discover/branch-view';

export const metadata: Metadata = {
  title: 'Restaurant',
};

export default async function BranchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BranchView id={id} />;
}
