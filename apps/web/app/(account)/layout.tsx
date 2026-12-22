import { SiteHeader } from '@/components/discover/site-header';

// Signed-in pages of the diner site, such as claiming a restaurant: the
// diner header, but not in publicRoutes, so proxy.ts sends visitors to sign in
export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-cream text-ink">
      <SiteHeader />
      {children}
    </div>
  );
}
