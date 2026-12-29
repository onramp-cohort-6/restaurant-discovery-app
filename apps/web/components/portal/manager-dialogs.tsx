'use client';

import { useState } from 'react';
import { toast } from './portal-toast';
import type {
  PortalBranchListItem,
  PortalStaffMember,
  PortalStaffMoveRequest,
  PortalStaffResponse,
} from '@repo/contracts';
import { PORTAL_STAFF_KEY } from '@/hooks/use-portal-staff';
import { apiDelete, apiPatch } from '@/lib/api';
import { PickMenu } from '@/components/discover/pick-menu';
import { branchOptions } from './add-manager-form';
import { ConfirmDialog } from './confirm-dialog';

interface ManagerDialogProps {
  member: PortalStaffMember;
  onSaved: (next: PortalStaffResponse) => Promise<void>;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}

export function MoveManagerDialog({
  member,
  branches,
  onSaved,
  onClose,
  onCloseAutoFocus,
}: ManagerDialogProps & { branches: PortalBranchListItem[] }) {
  const [branchId, setBranchId] = useState(member.branch?.id ?? '');
  const target = branches.find((branch) => branch.id === branchId);

  return (
    <ConfirmDialog
      title={`Move ${member.name}`}
      description="They manage one branch at a time. The change applies at once: they lose access to the old branch."
      action="Move manager"
      disabled={!target || branchId === member.branch?.id}
      run={async () => {
        const body: PortalStaffMoveRequest = { branchId };
        await onSaved(
          await apiPatch<PortalStaffResponse>(
            `${PORTAL_STAFF_KEY}/${member.id}`,
            body,
          ),
        );
        toast.success(`${member.name} now manages ${target?.name}.`);
      }}
      onClose={onClose}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <PickMenu
        label="Branch"
        value={branchId}
        options={branchOptions(branches)}
        onChange={setBranchId}
        className="min-h-11 w-full"
      />
    </ConfirmDialog>
  );
}

export function RemoveManagerDialog({
  member,
  onSaved,
  onClose,
  onCloseAutoFocus,
}: ManagerDialogProps) {
  return (
    <ConfirmDialog
      title={`Remove ${member.name}?`}
      description={`They lose access to ${member.branch?.name ?? 'the restaurant'} at once. Their Tawla account stays, and you can add them again.`}
      action="Remove manager"
      run={async () => {
        await onSaved(
          await apiDelete<PortalStaffResponse>(
            `${PORTAL_STAFF_KEY}/${member.id}`,
          ),
        );
        toast.success(`${member.name} is no longer on your staff.`);
      }}
      onClose={onClose}
      onCloseAutoFocus={onCloseAutoFocus}
    />
  );
}
