import Link from 'next/link';
import type { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';

interface LoadErrorProps {
  error: ApiError;
  what: string; // "restaurant", "place"
  onRetry: () => void;
}

// A branch or restaurant page that couldn't load: gone (404) or a failure
// worth retrying
export function LoadError({ error, what, onRetry }: LoadErrorProps) {
  const notFound = error.status === 404;
  const tooMany = error.status === 429;
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-white p-6"
    >
      <p className="font-display text-xl font-bold">
        {notFound
          ? `We couldn’t find this ${what}.`
          : `We couldn’t load this ${what}.`}
      </p>
      <p className="text-sm text-ink-muted">
        {notFound
          ? 'It may have closed, or the link may be wrong.'
          : tooMany
            ? 'Too many requests right now. Wait a minute and try again.'
            : 'Check your connection and try again.'}
      </p>
      {notFound ? (
        <Link
          href="/search"
          className="inline-flex min-h-10 items-center rounded-full bg-terracotta px-5 text-[15px] font-semibold text-white hover:bg-terracotta-dark"
        >
          Browse restaurants
        </Link>
      ) : (
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
