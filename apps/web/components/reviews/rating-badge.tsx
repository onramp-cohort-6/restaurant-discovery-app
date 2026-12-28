import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

// "5.0" on a review, "4 · Really good" in the form
export function RatingBadge({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cn(
        'inline-flex h-7 min-w-11 items-center justify-center rounded-lg bg-terracotta px-2 text-sm font-bold text-white',
        className,
      )}
      {...props}
    />
  );
}
