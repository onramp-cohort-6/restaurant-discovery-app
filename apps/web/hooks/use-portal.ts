'use client';

import useSWR from 'swr';
import type {
  PortalAreasResponse,
  PortalContextResponse,
} from '@repo/contracts';
import { useEditor } from '@/components/portal/editor-context';
import type { ApiError } from '@/lib/api';

// The owner portal's shell: the staff member's restaurant, role and, for a
// manager, branch. Only staff load it (diners and admins get a 403).
export function usePortalContext(enabled = true) {
  return useSWR<PortalContextResponse, ApiError>(enabled ? '/portal' : null);
}

// Every area a branch can be in, grouped by city: it rarely changes
export function usePortalAreas() {
  return useSWR<PortalAreasResponse, ApiError>(useEditor().areasKey, {
    revalidateIfStale: false,
  });
}

// Whether the caller edits the whole restaurant: its owner or an admin, not a
// manager. Undefined while it loads.
export function useCanEditAll(): boolean | undefined {
  const { isAdmin } = useEditor();
  const portal = usePortalContext(!isAdmin);
  return isAdmin || (portal.data && portal.data.role === 'OWNER');
}
