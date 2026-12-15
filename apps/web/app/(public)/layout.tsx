import { SiteHeader } from '@/components/discover/site-header';

// The diner site: browse, branch and restaurant pages. Reachable signed out
// (see publicRoutes in proxy.ts).
export default function PublicLayout({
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
