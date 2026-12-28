import { Loader2 } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

// A portal page's heading: "OWNER ONLY" above "Restaurant settings"
export function PortalHeader({
  eyebrow,
  title,
  titleRef,
  children,
}: {
  eyebrow?: string;
  title: string;
  // Lets the page move the keyboard focus to its title
  titleRef?: React.Ref<HTMLHeadingElement>;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        {eyebrow && (
          <span className="text-xs font-semibold tracking-[0.08em] text-ink-muted uppercase">
            {eyebrow}
          </span>
        )}
        <h1
          ref={titleRef}
          tabIndex={titleRef ? -1 : undefined}
          className="font-display text-[clamp(28px,4vw,40px)] leading-none font-bold tracking-[-0.02em] outline-none"
        >
          {title}
        </h1>
      </div>
      {children && <div className="flex flex-wrap gap-3">{children}</div>}
    </header>
  );
}

// A white card of the portal: "Details", "Opening hours", "Photos"
export function PortalCard({
  title,
  action,
  className,
  children,
}: {
  title?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        'flex flex-col gap-4 rounded-[20px] border border-line bg-white p-6',
        className,
      )}
    >
      {(title || action) && (
        <div className="flex items-center justify-between gap-3">
          {title && (
            <h2 className="font-display text-xl font-bold tracking-[-0.01em]">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

// Why a page isn't shown: a manager on an owner's page, an archived branch
export function PortalNotice({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-[20px] border border-line bg-white p-6"
    >
      <p className="font-display text-xl font-bold">{title}</p>
      {children && <div className="text-ink-muted">{children}</div>}
    </div>
  );
}

export const PRIMARY_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-terracotta px-5 text-[15px] font-semibold text-white hover:bg-terracotta-dark disabled:opacity-60';
export const SECONDARY_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line-strong bg-white px-5 text-[15px] font-semibold hover:bg-sand disabled:opacity-60';

export function Spinner({ show }: { show: boolean }) {
  return show ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null;
}

// An error from the API, as a toast can show it
export function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Something went wrong. Please try again.';
}
