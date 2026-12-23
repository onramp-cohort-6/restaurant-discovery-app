'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSWRConfig } from 'swr';
import { toast } from './portal-toast';
import type {
  PortalBranchResponse,
  PortalBranchSaveRequest,
} from '@repo/contracts';
import { useCatalogueOptions } from '@/hooks/use-catalogue-options';
import { usePortalAreas, usePortalContext } from '@/hooks/use-portal';
import { portalBranchKey } from '@/hooks/use-portal-branch';
import { PORTAL_BRANCHES_KEY } from '@/hooks/use-portal-branches';
import { apiPost } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { BranchForm } from './branch-form';
import { PortalNotice, errorMessage } from './portal-ui';

// "Add branch" (owner only): the branch form, empty. Photos are added in the
// editor it opens next.
export function NewBranch() {
  const router = useRouter();
  const [added, setAdded] = useState(false);
  const { mutate } = useSWRConfig();
  const portal = usePortalContext();
  const areas = usePortalAreas();
  const catalogue = useCatalogueOptions();

  if (portal.data && portal.data.role !== 'OWNER') {
    return <PortalNotice title="Only the owner can add a branch" />;
  }
  const failed = areas.error ?? catalogue.error;
  if (failed && !(areas.data && catalogue.data)) {
    return (
      <LoadError
        error={failed}
        what="page"
        onRetry={() => {
          void areas.mutate();
          void catalogue.mutate();
        }}
      />
    );
  }
  if (!areas.data || !catalogue.data || !portal.data) {
    return <Skeleton aria-busy className="h-[640px] rounded-[20px] bg-sand" />;
  }

  const create = async (form: PortalBranchSaveRequest) => {
    if (added) return;
    try {
      const branch = await apiPost<PortalBranchResponse>(
        PORTAL_BRANCHES_KEY,
        form,
      );
      await mutate(portalBranchKey(branch.id), branch, { revalidate: false });
      void mutate(PORTAL_BRANCHES_KEY);
      void mutate('/portal');
      toast.success(`${branch.name} added. Now add its photos.`);
      // Stays locked until the editor opens: a second click would add the
      // branch twice, and branches can't be deleted
      setAdded(true);
      router.push(`/portal/branches/${branch.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <BranchForm
      areas={areas.data}
      tags={catalogue.data.tags}
      submitLabel="Add branch"
      busy={added}
      onSubmit={create}
      header={
        <div className="flex flex-col gap-2">
          <Link
            href="/portal/branches"
            className="self-start text-sm font-semibold text-terracotta underline underline-offset-2 hover:text-terracotta-dark"
          >
            ← Branches
          </Link>
          <h1 className="font-display text-[clamp(28px,4vw,40px)] leading-none font-bold tracking-[-0.02em]">
            Add a branch
          </h1>
        </div>
      }
    />
  );
}
