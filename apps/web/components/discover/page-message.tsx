import Link from 'next/link';
import type { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';

interface PageMessageProps {
  error: ApiError;
  what: string; // "branch", "restaurant"
  onRetry: () => void;
}

// A branch or restaurant page that couldn't load: gone, or a failed request.
// A malformed ID (400) is as good as missing to a diner.
export function PageMessage({ error, what, onRetry }: PageMessageProps) {
  const missing = error.status === 404 || error.status === 400;
  return (
    <main className="mx-auto w-full max-w-[1320px] px-4 pt-10 pb-20 md:px-8">
      <div className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-white p-6">
        <p className="font-semibold">
          {missing
            ? `We couldn’t find this ${what}.`
            : `We couldn’t load this ${what}.`}
        </p>
        <p className="text-sm text-ink-muted">
          {missing
            ? 'It may have closed or moved. Browse other places instead.'
            : 'Check your connection and try again.'}
        </p>
        {missing ? (
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/search">Browse restaurants</Link>
          </Button>
        ) : (
          <Button variant="outline" className="rounded-full" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    </main>
  );
}
