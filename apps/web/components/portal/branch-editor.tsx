'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSWRConfig } from 'swr';
import { toast } from './portal-toast';
import { Archive, ExternalLink, RotateCcw } from 'lucide-react';
import type {
  PortalBranchResponse,
  PortalBranchSaveRequest,
  PortalBranchUpdateRequest,
} from '@repo/contracts';
import { useCatalogueOptions } from '@/hooks/use-catalogue-options';
import { useCanEditAll, usePortalAreas } from '@/hooks/use-portal';
import { usePortalBranch } from '@/hooks/use-portal-branch';
import { ApiError, apiPost, apiPut } from '@/lib/api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { BranchForm } from './branch-form';
import { branchKey, useEditor } from './editor-context';
import { PhotosCard } from './photos-card';
import {
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  Spinner,
  errorMessage,
} from './portal-ui';

// "Branch editor", design Option A: an owner edits any branch, a manager their
// own, and an admin any branch of any restaurant. An archived branch is
// read-only until the owner or an admin restores it.
export function BranchEditor({ id }: { id: string }) {
  const { mutate } = useSWRConfig();
  const editor = useEditor();
  const key = branchKey(editor, id);
  const branch = usePortalBranch(id);
  const areas = usePortalAreas();
  const catalogue = useCatalogueOptions();
  const canEditAll = useCanEditAll();

  const failed = branch.error ?? areas.error ?? catalogue.error;
  if (failed && !(branch.data && areas.data && catalogue.data)) {
    return (
      <LoadError
        error={failed}
        what="branch"
        onRetry={() => {
          void branch.mutate();
          void areas.mutate();
          void catalogue.mutate();
        }}
      />
    );
  }
  if (
    !branch.data ||
    !areas.data ||
    !catalogue.data ||
    canEditAll === undefined
  ) {
    return <Skeleton aria-busy className="h-[640px] rounded-[20px] bg-sand" />;
  }

  const data = branch.data;

  // Every place that shows the branch: the editor, the list, the shell's
  // count. The response is shown at once, then the branch is read again: a
  // slower response to an earlier change (a save that started before a photo
  // was removed or the branch archived) mustn't be the one that stays.
  const saved = async (next: PortalBranchResponse) => {
    await mutate(key, next);
    void mutate(editor.branchesKey);
    void mutate(editor.isAdmin ? editor.restaurantKey : '/portal');
  };

  const save = async (
    form: PortalBranchSaveRequest,
    version: string | undefined,
  ) => {
    try {
      const next = await apiPut<PortalBranchResponse>(key, {
        ...form,
        version: version ?? '',
      } satisfies PortalBranchUpdateRequest);
      await saved(next);
      toast.success('Branch saved.');
      return next;
    } catch (error) {
      toast.error(errorMessage(error));
      // Changed by someone else, or archived, since the form was loaded:
      // show the latest version, so the change can be made on top of it
      if (error instanceof ApiError && error.status === 409) {
        return branch.mutate();
      }
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {data.archived && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-line bg-cream-deep p-5"
        >
          <p>
            <span className="font-semibold">This branch is archived.</span>{' '}
            Diners can’t find it.{' '}
            {canEditAll
              ? 'Restore it to edit it.'
              : 'Only the owner can restore it.'}
          </p>
          {canEditAll && <RestoreButton branchKey={key} onDone={saved} />}
        </div>
      )}

      <BranchForm
        // A fresh form when the branch is restored or archived
        key={String(data.archived)}
        branch={data}
        areas={areas.data}
        tags={catalogue.data.tags}
        disabled={data.archived}
        submitLabel="Save changes"
        onSubmit={save}
        header={
          <div className="flex flex-col gap-2">
            <Link
              href={editor.branchesHref}
              className="self-start text-sm font-semibold text-terracotta underline underline-offset-2 hover:text-terracotta-dark"
            >
              {editor.isAdmin ? '← Restaurant and branches' : '← Branches'}
            </Link>
            <h1 className="font-display text-[clamp(28px,4vw,40px)] leading-none font-bold tracking-[-0.02em]">
              {data.name}
            </h1>
            {!data.archived && (
              <Link
                href={`/branches/${id}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-ink-muted hover:text-ink"
              >
                View public page
                <ExternalLink className="size-3.5" aria-hidden />
              </Link>
            )}
          </div>
        }
      >
        <PhotosCard branch={data} disabled={data.archived} />
      </BranchForm>

      {canEditAll && !data.archived && (
        <ArchiveSection branchKey={key} name={data.name} onDone={saved} />
      )}
    </div>
  );
}

function RestoreButton({
  branchKey,
  onDone,
}: {
  branchKey: string;
  onDone: (next: PortalBranchResponse) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={SECONDARY_BUTTON}
      onClick={async () => {
        setBusy(true);
        try {
          await onDone(
            await apiPost<PortalBranchResponse>(`${branchKey}/restore`),
          );
          toast.success('Branch restored. Diners can find it again.');
        } catch (error) {
          toast.error(errorMessage(error));
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Spinner show /> : <RotateCcw className="size-4" aria-hidden />}
      Restore branch
    </button>
  );
}

// Owner only: archiving hides the branch from diners and keeps its reviews
function ArchiveSection({
  branchKey,
  name,
  onDone,
}: {
  branchKey: string;
  name: string;
  onDone: (next: PortalBranchResponse) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const archive = async () => {
    setBusy(true);
    try {
      await onDone(await apiPost<PortalBranchResponse>(`${branchKey}/archive`));
      setOpen(false);
      toast.success(`${name} is archived.`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-line bg-white p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-xl font-bold">Archive this branch</h2>
        <p className="text-sm text-ink-muted">
          Diners will no longer find it. Its reviews are kept, and you can
          restore it at any time.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={SECONDARY_BUTTON}
      >
        <Archive className="size-4" aria-hidden />
        Archive
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive {name}?</DialogTitle>
            <DialogDescription>
              It disappears from search and its page closes for diners. Nothing
              is deleted: restore it to bring it back.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className={SECONDARY_BUTTON}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void archive()}
              className={PRIMARY_BUTTON}
            >
              <Spinner show={busy} />
              Archive branch
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
