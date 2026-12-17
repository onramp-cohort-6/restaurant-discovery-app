import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SearchView } from '@/components/discover/search-view';

export const metadata: Metadata = {
  title: 'Discover restaurants',
};

// Browse and filter. The filters live in the URL, which SearchView reads on
// the client, so it renders inside Suspense.
export default function SearchPage() {
  return (
    <Suspense>
      <SearchView />
    </Suspense>
  );
}
