'use client';

import { useRef, useState } from 'react';
import { useSWRConfig } from 'swr';
import type { PortalStaffMember, PortalStaffResponse } from '@repo/contracts';
import { usePortalContext } from '@/hooks/use-portal';
import { usePortalBranches } from '@/hooks/use-portal-branches';
import { PORTAL_STAFF_KEY, usePortalStaff } from '@/hooks/use-portal-staff';
import { initials } from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { AddManagerForm } from './add-manager-form';
import { useEditor } from './editor-context';
import { MoveManagerDialog, RemoveManagerDialog } from './manager-dialogs';
import { PortalHeader, PortalNotice, SECONDARY_BUTTON } from './portal-ui';

// "Staff", design Option A (owner only): the owner, each manager with their
// branch, and a form to add one. There are no invitations: a manager is an
// existing account, with exactly one branch.
export function StaffPage() {
  const { mutate } = useSWRConfig();
  const editor = useEditor();
  const portal = usePortalContext();
  const isOwner = portal.data?.role === 'OWNER';
  const staff = usePortalStaff(isOwner);
  const branches = usePortalBranches();
  const [moving, setMoving] = useState<PortalStaffMember | null>(null);
  const [removing, setRemoving] = useState<PortalStaffMember | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  // The Move or Remove button that opened the dialog
  const opener = useRef<HTMLElement>(null);

  if (portal.data && !isOwner) {
    return <PortalNotice title="Only the owner can manage staff" />;
  }
  const failed = staff.error ?? branches.error;
  if (failed && !(staff.data && branches.data)) {
    return (
      <LoadError
        error={failed}
        what="page"
        onRetry={() => {
          void staff.mutate();
          void branches.mutate();
        }}
      />
    );
  }
  if (!staff.data || !branches.data) {
    return <Skeleton aria-busy className="h-80 rounded-[20px] bg-sand" />;
  }

  // The response is shown at once, then read again, as in the settings. The
  // branches list names each branch's managers.
  const saved = async (next: PortalStaffResponse) => {
    await mutate(PORTAL_STAFF_KEY, next);
    void mutate(editor.branchesKey);
  };
  // The dialogs have no trigger of their own, so closing one would drop the
  // keyboard focus. A removed manager's button is gone: the title gets it.
  const returnFocus = (event: Event) => {
    event.preventDefault();
    if (opener.current?.isConnected) opener.current.focus();
    else title.current?.focus();
  };
  const openBranches = branches.data.items.filter((item) => !item.archived);

  return (
    <div className="flex flex-col gap-6">
      <PortalHeader eyebrow="Owner only" title="Staff" titleRef={title} />
      <p className="max-w-[70ch] text-[15px] leading-normal text-[#3A2A1C]">
        Branch managers edit their branch’s hours, photos, details and tags.
        They can’t see restaurant settings or staff. A manager works for one
        restaurant only, at one branch.
      </p>

      {/* relative: keeps the sr-only header inside the scrolling area */}
      <div className="relative overflow-x-auto rounded-[20px] border border-line bg-white">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs font-semibold tracking-[0.06em] text-ink-muted uppercase">
              <th scope="col" className="py-3 pr-4 pl-6">
                Person
              </th>
              <th scope="col" className="py-3 pr-4">
                Branch
              </th>
              <th scope="col" className="py-3 pr-6">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {staff.data.items.map((member) => (
              <StaffRow
                key={member.id}
                member={member}
                canMove={openBranches.length > 1}
                onMove={(button) => {
                  opener.current = button;
                  setMoving(member);
                }}
                onRemove={(button) => {
                  opener.current = button;
                  setRemoving(member);
                }}
              />
            ))}
          </tbody>
        </table>
      </div>

      <AddManagerForm branches={openBranches} onSaved={saved} />

      {moving && (
        <MoveManagerDialog
          member={moving}
          branches={openBranches}
          onSaved={saved}
          onClose={() => setMoving(null)}
          onCloseAutoFocus={returnFocus}
        />
      )}
      {removing && (
        <RemoveManagerDialog
          member={removing}
          onSaved={saved}
          onClose={() => setRemoving(null)}
          onCloseAutoFocus={returnFocus}
        />
      )}
    </div>
  );
}

function StaffRow({
  member,
  canMove,
  onMove,
  onRemove,
}: {
  member: PortalStaffMember;
  canMove: boolean;
  onMove: (button: HTMLElement) => void;
  onRemove: (button: HTMLElement) => void;
}) {
  return (
    <tr className="border-b border-line last:border-0">
      <td className="py-3 pr-4 pl-6">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="inline-flex size-10 flex-none items-center justify-center rounded-full bg-[#e9d3b8] text-xs font-bold text-[#5a3322]"
          >
            {initials(member.name)}
          </span>
          <span className="flex flex-col">
            <span className="font-semibold">{member.name}</span>
            <span className="text-[13px] text-ink-muted">{member.email}</span>
          </span>
        </span>
      </td>
      <td className="py-3 pr-4">
        {member.branch ? member.branch.name : 'Owner · all branches'}
      </td>
      <td className="py-3 pr-6">
        {member.role === 'MANAGER' && (
          <span className="flex items-center justify-end gap-4">
            {canMove && (
              <button
                type="button"
                onClick={(event) => onMove(event.currentTarget)}
                aria-label={`Move ${member.name}`}
                className={`${SECONDARY_BUTTON} min-h-9 text-sm`}
              >
                Move
              </button>
            )}
            <button
              type="button"
              onClick={(event) => onRemove(event.currentTarget)}
              aria-label={`Remove ${member.name}`}
              className="min-h-9 text-sm font-semibold text-terracotta-dark hover:underline"
            >
              Remove
            </button>
          </span>
        )}
      </td>
    </tr>
  );
}
