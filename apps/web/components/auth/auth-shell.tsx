import Link from 'next/link';
import { SiteLogo } from '@/components/discover/site-logo';
import { cn } from '@/lib/utils';

// The design's stand-in for a photo of a mezze spread
const MEZZE =
  'bg-[#7a4b2e] bg-[image:radial-gradient(circle_at_34%_40%,#d9a441_0_9%,#f2eadb_9.5%_15%,transparent_15.5%),radial-gradient(circle_at_66%_62%,#6e8b3d_0_9%,#f2eadb_9.5%_15%,transparent_15.5%),radial-gradient(circle_at_70%_26%,#c9452a_0_6%,#f2eadb_6.5%_10%,transparent_10.5%)]';

// The sign-in and sign-up pages, as in design Option A (screen 7), without its
// password, Google and Apple parts: Tawla signs in by emailed link only.
export function AuthShell({
  active,
  title,
  children,
}: {
  active: '/login' | '/sign-up';
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-cream text-ink">
      <div
        className={cn(
          'hidden flex-1 flex-col justify-between p-10 lg:flex',
          MEZZE,
        )}
      >
        <SiteLogo inverted className="self-start" />
        <p className="max-w-[440px] rounded-[20px] bg-[#140e0a]/65 p-6 font-display text-[28px] leading-[1.2] font-bold tracking-[-0.02em] text-white">
          Save the places you love. Get picks that actually fit you.
        </p>
      </div>

      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="flex w-full max-w-[420px] flex-col gap-6">
          <SiteLogo className="self-start lg:hidden" />
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-4xl font-bold tracking-[-0.02em]">
              {title}
            </h1>
            <p className="text-[15px] leading-normal text-ink-muted">
              A free account lets you search in your own words, save favourites
              and write reviews. Browsing and filters need no account.
            </p>
          </div>

          <nav
            aria-label="Account"
            className="flex rounded-full bg-[#efe8de] p-1"
          >
            <Tab href="/login" active={active}>
              Sign in
            </Tab>
            <Tab href="/sign-up" active={active}>
              Create account
            </Tab>
          </nav>

          {children}
        </div>
      </main>
    </div>
  );
}

function Tab({
  href,
  active,
  children,
}: {
  href: string;
  active: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={href === active ? 'page' : undefined}
      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full text-sm font-semibold text-ink-muted outline-none hover:text-ink focus-visible:ring-[3px] focus-visible:ring-terracotta/40 aria-[current=page]:bg-white aria-[current=page]:text-ink aria-[current=page]:shadow-sm"
    >
      {children}
    </Link>
  );
}
