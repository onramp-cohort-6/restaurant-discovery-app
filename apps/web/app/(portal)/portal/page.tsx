import { redirect } from 'next/navigation';

// The portal opens on its branches until the owner dashboard lands (Dev 2)
export default function PortalPage() {
  redirect('/portal/branches');
}
