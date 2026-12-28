'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import type { AdminUserResponse } from '@repo/contracts';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  Spinner,
  errorMessage,
} from '@/components/portal/portal-ui';

export type UserAction =
  'suspend' | 'reinstate' | 'make-admin' | 'remove-admin';

function wording(
  { name, membership }: AdminUserResponse,
  action: UserAction,
): { title: string; description: string; confirm: string } {
  switch (action) {
    case 'suspend':
      return {
        title: `Suspend ${name}?`,
        description: `They are signed out everywhere at once and can’t sign in until you reinstate them.${
          membership?.role === 'OWNER'
            ? ` ${membership.restaurantName} stays claimed and public, and its managers keep their access.`
            : ''
        }`,
        confirm: 'Suspend',
      };
    case 'reinstate':
      return {
        title: `Reinstate ${name}?`,
        description: 'They can sign in again, with the access they had before.',
        confirm: 'Reinstate',
      };
    case 'make-admin':
      return {
        title: `Make ${name} an admin?`,
        description:
          'They can decide claims, suspend people and give others admin access. Admins can’t write reviews or claim a restaurant.',
        confirm: 'Make admin',
      };
    case 'remove-admin':
      return {
        title: `Remove ${name}’s admin access?`,
        description: 'They lose the admin panel at once and become a diner.',
        confirm: 'Remove admin',
      };
  }
}

export function UserActionDialog({
  user,
  action,
  run,
  onClose,
  onCloseAutoFocus,
}: {
  user: AdminUserResponse;
  action: UserAction;
  run: () => Promise<void>;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [busy, setBusy] = useState(false);
  const { title, description, confirm } = wording(user, action);

  const submit = async () => {
    setBusy(true);
    try {
      await run();
    } catch (error) {
      toast.error(errorMessage(error));
    }
    // Closed either way: after a refusal the list shows the account as it is
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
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
            disabled={busy}
            onClick={() => void submit()}
            className={PRIMARY_BUTTON}
          >
            <Spinner show={busy} />
            {confirm}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
