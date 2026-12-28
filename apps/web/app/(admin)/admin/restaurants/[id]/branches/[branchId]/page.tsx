import type { Metadata } from 'next';
import { AdminBranchEditor } from '@/components/admin/restaurant-editor';

export const metadata: Metadata = {
  title: 'Edit branch',
};

// Any branch's details, hours, photos and tags
export default async function AdminBranchPage({
  params,
}: {
  params: Promise<{ id: string; branchId: string }>;
}) {
  const { id, branchId } = await params;
  return <AdminBranchEditor restaurantId={id} branchId={branchId} />;
}
