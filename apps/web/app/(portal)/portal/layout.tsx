import { PortalShell } from '@/components/portal/portal-shell';

// The owner portal, design Option A: a light sidebar beside each portal page.
// Not in publicRoutes, so proxy.ts sends visitors to sign in.
export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalShell>{children}</PortalShell>;
}
