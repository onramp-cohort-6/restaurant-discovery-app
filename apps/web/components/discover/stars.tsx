import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

// A 1-5 rating as five stars
export function Stars({
  rating,
  className,
}: {
  rating: number;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={`${rating} out of 5 stars`}
      className={cn('inline-flex gap-0.5', className)}
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          aria-hidden
          className={cn(
            'size-4',
            value <= rating
              ? 'fill-star text-star'
              : 'fill-sand text-line-strong',
          )}
        />
      ))}
    </span>
  );
}
