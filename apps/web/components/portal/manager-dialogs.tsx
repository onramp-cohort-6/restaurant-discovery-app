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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PickMenu } from '@/components/discover/pick-menu';
import { branchOptions } from './add-manager-form';
import {
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  Spinner,
  errorMessage,
} from './portal-ui';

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
    <ManagerDialog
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
    </ManagerDialog>
  );
}

export function RemoveManagerDialog({
  member,
  onSaved,
  onClose,
  onCloseAutoFocus,
}: ManagerDialogProps) {
  return (
    <ManagerDialog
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

function ManagerDialog({
  title,
  description,
  action,
  disabled = false,
  run,
  onClose,
  onCloseAutoFocus,
  children,
}: {
  title: string;
  description: string;
  action: string;
  disabled?: boolean;
  run: () => Promise<void>;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  children?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await run();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={SECONDARY_BUTTON}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || disabled}
            onClick={() => void confirm()}
            className={PRIMARY_BUTTON}
          >
            <Spinner show={busy} />
            {action}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
