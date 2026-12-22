import { redirect } from 'next/navigation';

// The claims queue is the admin panel's first page
export default function AdminPage() {
  redirect('/admin/claims');
}
