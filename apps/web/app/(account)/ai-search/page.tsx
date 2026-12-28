import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AiSearchView } from '@/components/discover/ai-search-view';

export const metadata: Metadata = {
  title: 'Search in your own words',
};

// The search lives in the URL, which AiSearchView reads on the client
export default function AiSearchPage() {
  return (
    <Suspense>
      <AiSearchView />
    </Suspense>
  );
}
