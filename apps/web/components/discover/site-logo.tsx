import Link from 'next/link';
import { cn } from '@/lib/utils';
import { LogoIcon } from './icons';

export const SITE_NAME = 'Tawla';

// The logo, linking home. `inverted` is for a dark background.
export function SiteLogo({
  inverted = false,
  className,
}: {
  inverted?: boolean;
  className?: string;
}) {
  return (
    <Link
      href="/search"
      className={cn(
        'inline-flex items-center gap-2.5 font-display text-[26px] font-extrabold tracking-[-0.04em]',
        inverted && 'text-white',
        className,
      )}
    >
      <span
        className={cn(
          'inline-flex size-[30px] items-center justify-center rounded-full',
          inverted ? 'bg-white text-terracotta' : 'bg-terracotta text-white',
        )}
      >
        <LogoIcon size={16} />
      </span>
      {SITE_NAME}
    </Link>
  );
}
