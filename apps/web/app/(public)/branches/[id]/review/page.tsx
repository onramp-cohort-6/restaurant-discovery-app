import type { Metadata } from 'next';
import { WriteReviewView } from '@/components/reviews/write-review-view';

export const metadata: Metadata = {
  title: 'Write a review',
};

export default async function WriteReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <WriteReviewView branchId={id} />;
}
