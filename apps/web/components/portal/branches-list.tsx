'use client';

import Link from 'next/link';
import { Plus, Star } from 'lucide-react';
import type { PortalBranchListItem } from '@repo/contracts';
import { useCanEditAll } from '@/hooks/use-portal';
import { usePortalBranches } from '@/hooks/use-portal-branches';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { PhotoPlaceholder } from '@/components/discover/photo-placeholder';
import { cn } from '@/lib/utils';
import { useEditor } from './editor-context';
import { PortalHeader, PRIMARY_BUTTON, SECONDARY_BUTTON } from './portal-ui';

// "Branches", design Option A: every branch for the owner, archived ones last;
// a manager's own branch for a manager. An admin sees them on the page of the
// restaurant they edit; only its owner adds one.
export function BranchesList() {
  const branches = usePortalBranches();
  const { isAdmin } = useEditor();
  const canEditAll = useCanEditAll();

  if (branches.error && !branches.data) {
    return (
      <LoadError
        error={branches.error}
        what="page"
        onRetry={() => void branches.mutate()}
      />
    );
  }
  if (!branches.data || canEditAll === undefined) {
    return <Skeleton aria-busy className="h-80 rounded-[20px] bg-sand" />;
  }

  const { items } = branches.data;
  const open = items.filter((item) => !item.archived).length;

  return (
    <div className="flex flex-col gap-6">
      {!isAdmin && (
        <PortalHeader
          eyebrow={
            canEditAll
              ? `All ${open} ${open === 1 ? 'branch' : 'branches'}`
              : 'Your branch'
          }
          title="Branches"
        >
          {canEditAll && (
            <Link href="/portal/branches/new" className={PRIMARY_BUTTON}>
              <Plus className="size-4" aria-hidden />
              Add branch
            </Link>
          )}
        </PortalHeader>
      )}

      {/* relative: keeps the headers' sr-only labels inside the scroll area */}
      <div className="relative overflow-x-auto rounded-[20px] border border-line bg-white">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs font-semibold tracking-[0.06em] text-ink-muted uppercase">
              <th scope="col" className="py-3 pr-4 pl-6">
                <span className="sr-only">Photo</span>
              </th>
              <th scope="col" className="py-3 pr-4">
                Branch
              </th>
              <th scope="col" className="py-3 pr-4">
                Rating
              </th>
              <th scope="col" className="py-3 pr-4">
                Price per person
              </th>
              <th scope="col" className="py-3 pr-4">
                Manager
              </th>
              <th scope="col" className="py-3 pr-6">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <BranchRow key={item.id} branch={item} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BranchRow({ branch }: { branch: PortalBranchListItem }) {
  const { isAdmin, branchesHref } = useEditor();
  return (
    <tr
      className={cn(
        'border-b border-line last:border-0',
        branch.archived && 'text-ink-muted',
      )}
    >
      <td className="py-3 pr-4 pl-6">
        {branch.coverUrl ? (
          // A presigned link to the bucket: next/image would need its host
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branch.coverUrl}
            alt=""
            className={cn(
              'size-12 rounded-xl object-cover',
              branch.archived && 'opacity-50',
            )}
          />
        ) : (
          <PhotoPlaceholder className="size-12 rounded-xl" />
        )}
      </td>
      <td className="py-3 pr-4">
        <span className="flex flex-col">
          <span className="flex items-center gap-2 font-semibold text-ink">
            {branch.name}
            {branch.archived && (
              <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
                Archived
              </span>
            )}
          </span>
          <span className="text-xs text-ink-muted">
            {branch.address ?? branch.area.name}
          </span>
        </span>
      </td>
      <td className="py-3 pr-4">
        {branch.ratingAvg === null || branch.ratingCount === 0 ? (
          <span className="text-ink-muted">New</span>
        ) : (
          <span className="inline-flex items-center gap-1 font-semibold">
            <Star className="size-3.5 fill-star text-star" aria-hidden />
            {branch.ratingAvg.toFixed(1)}
          </span>
        )}
      </td>
      <td className="py-3 pr-4">
        {branch.avgPricePerPerson === null
          ? '—'
          : `$${branch.avgPricePerPerson}`}
      </td>
      <td className="py-3 pr-4">
        {branch.managers.length > 0
          ? branch.managers.map((manager) => manager.name).join(', ')
          : '—'}
      </td>
      <td className="py-3 pr-6 text-right">
        <Link
          href={
            isAdmin
              ? `${branchesHref}/branches/${branch.id}`
              : `${branchesHref}/${branch.id}`
          }
          aria-label={`Edit ${branch.name}`}
          className={cn(SECONDARY_BUTTON, 'min-h-9 px-5 text-sm')}
        >
          Edit
        </Link>
      </td>
    </tr>
  );
}
