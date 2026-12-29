'use client';

import { useState } from 'react';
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
} from './portal-ui';
import { toast } from './portal-toast';

// Asks before a change in the portal. It stays open, with the reason in a
// toast, when the change fails.
export function ConfirmDialog({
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
