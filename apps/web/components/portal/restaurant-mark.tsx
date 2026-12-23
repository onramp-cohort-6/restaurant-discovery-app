import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';

// A restaurant's logo, or its initials on terracotta as the design draws them
// when there is none
export function RestaurantMark({
  name,
  logoUrl,
  className,
}: {
  name: string;
  logoUrl: string | null;
  className?: string;
}) {
  if (logoUrl) {
    return (
      // A presigned link to the bucket: next/image would need its host
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt={`${name} logo`}
        className={cn('flex-none object-cover', className)}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={`${name} logo`}
      className={cn(
        'inline-flex flex-none items-center justify-center bg-terracotta font-bold text-white',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
