import { cn } from '@/lib/utils';

// The design's empty photo (".ph-empty"): shown until branch photos and
// restaurant logos can be uploaded
export function PhotoPlaceholder({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden bg-[repeating-linear-gradient(135deg,#efe8de_0_12px,#f6f1e9_12px_24px)]',
        className,
      )}
    >
      {children}
    </div>
  );
}
