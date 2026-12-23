import type { Metadata } from 'next';
import { BranchEditor } from '@/components/portal/branch-editor';

export const metadata: Metadata = {
  title: 'Edit branch',
};

// A branch's details, hours, photos and tags
export default async function PortalBranchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BranchEditor id={id} />;
}
