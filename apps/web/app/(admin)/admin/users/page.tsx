import type { Metadata } from 'next';
import { UsersPage } from '@/components/admin/users-page';

export const metadata: Metadata = {
  title: 'Users',
};

// Find an account, suspend it, or give it admin access
export default function AdminUsersPage() {
  return <UsersPage />;
}
