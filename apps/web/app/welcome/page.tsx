import type { Metadata } from 'next';
import { WelcomeView } from '@/components/account/welcome-view';
import { SiteLogo } from '@/components/discover/site-logo';

export const metadata: Metadata = {
  title: 'Pick your cuisines',
};

// The last step of sign-up, after the emailed link. Not in publicRoutes, so
// proxy.ts sends visitors to sign in.
export default function WelcomePage() {
  return (
    <div className="min-h-screen bg-cream px-4 py-14 text-ink">
      <main className="mx-auto flex w-full max-w-[760px] flex-col gap-6">
        <SiteLogo className="self-start" />
        <WelcomeView />
      </main>
    </div>
  );
}
