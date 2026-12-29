import type { Metadata } from 'next';
import { ReviewsInbox } from '@/components/portal/reviews-inbox';

export const metadata: Metadata = {
  title: 'Reviews',
};

// What diners wrote about the restaurant, or the manager's branch, to answer
export default function PortalReviewsPage() {
  return <ReviewsInbox />;
}
