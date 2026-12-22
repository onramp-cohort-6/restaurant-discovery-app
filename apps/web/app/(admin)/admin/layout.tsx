import { AdminShell } from '@/components/admin/admin-shell';

// The admin panel, design Option A: a dark sidebar beside each admin page.
// Not in publicRoutes, so proxy.ts sends visitors to sign in.
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminShell>{children}</AdminShell>;
}
