'use client';

import { useRef, useState } from 'react';
import { useSWRConfig } from 'swr';
import { toast } from './portal-toast';
import { ChevronLeft, ChevronRight, Upload, X } from 'lucide-react';
import {
  FILE_UPLOAD_FIELD,
  MAX_BRANCH_PHOTOS,
  UPLOAD_LIMITS,
  type PortalBranchResponse,
} from '@repo/contracts';
import { portalBranchKey } from '@/hooks/use-portal-branch';
import { PORTAL_BRANCHES_KEY } from '@/hooks/use-portal-branches';
import { apiDelete, apiPatch, apiPostForm } from '@/lib/api';
import { PhotoPlaceholder } from '@/components/discover/photo-placeholder';
import {
  PortalCard,
  SECONDARY_BUTTON,
  Spinner,
  errorMessage,
} from './portal-ui';

const PHOTO = UPLOAD_LIMITS.branchPhoto;
const ROUND_BUTTON =
  'inline-flex size-8 items-center justify-center rounded-full bg-white/95 text-ink shadow-sm hover:bg-white disabled:opacity-50';

// "Photos", design Option A. Each change is saved at once, apart from the
// branch form; the first photo is the cover.
export function PhotosCard({
  branch,
  disabled,
}: {
  branch: PortalBranchResponse;
  disabled?: boolean;
}) {
  const { mutate } = useSWRConfig();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const path = `${portalBranchKey(branch.id)}/photos`;
  const { photos } = branch;
  const full = photos.length >= MAX_BRANCH_PHOTOS;

  const run = async (work: () => Promise<PortalBranchResponse>) => {
    setBusy(true);
    try {
      const next = await work();
      // Shown at once, then read again, as the editor's own saves are
      await mutate(portalBranchKey(branch.id), next);
      // The list shows the cover
      void mutate(PORTAL_BRANCHES_KEY);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const upload = async (files: File[]) => {
    const types: readonly string[] = PHOTO.contentTypes;
    const room = MAX_BRANCH_PHOTOS - photos.length;
    if (files.length > room) {
      toast.error(
        `A branch can have ${MAX_BRANCH_PHOTOS} photos. You can add ${room} more.`,
      );
      return;
    }
    for (const file of files) {
      if (!types.includes(file.type)) {
        toast.error(`${file.name}: upload a JPEG, PNG or WebP image.`);
        return;
      }
      if (file.size > PHOTO.maxBytes) {
        toast.error(
          `${file.name} is larger than ${PHOTO.maxBytes / (1024 * 1024)} MB.`,
        );
        return;
      }
    }
    // One at a time, so they keep the order they were picked in
    for (const file of files) {
      const body = new FormData();
      body.append(FILE_UPLOAD_FIELD, file);
      await run(() => apiPostForm<PortalBranchResponse>(path, body));
    }
  };

  const move = (from: number, to: number) => {
    const ids = photos.map((photo) => photo.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id!);
    void run(() => apiPatch<PortalBranchResponse>(path, { photoIds: ids }));
  };

  const locked = disabled || busy;

  return (
    <PortalCard
      title="Photos"
      action={
        <>
          <input
            ref={input}
            type="file"
            multiple
            accept={PHOTO.contentTypes.join(',')}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = '';
              if (files.length > 0) void upload(files);
            }}
          />
          <button
            type="button"
            disabled={locked || full}
            onClick={() => input.current?.click()}
            className={SECONDARY_BUTTON}
          >
            {busy ? (
              <Spinner show />
            ) : (
              <Upload className="size-4" aria-hidden />
            )}
            Upload
          </button>
        </>
      }
    >
      {photos.length === 0 ? (
        <PhotoPlaceholder className="flex h-40 items-center justify-center rounded-2xl p-6 text-center">
          <span className="rounded-full bg-white/90 px-4 py-2 text-sm text-ink-muted">
            No photos yet. The first one you upload is the cover.
          </span>
        </PhotoPlaceholder>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              className="relative aspect-square overflow-hidden rounded-2xl bg-sand"
            >
              {/* A presigned link to the bucket: next/image would need its host */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.url}
                alt={`Photo ${index + 1}${index === 0 ? ' (cover)' : ''}`}
                className="size-full object-cover"
              />
              <button
                type="button"
                disabled={locked}
                onClick={() =>
                  void run(() =>
                    apiDelete<PortalBranchResponse>(`${path}/${photo.id}`),
                  )
                }
                aria-label={`Remove photo ${index + 1}`}
                className={`${ROUND_BUTTON} absolute top-2 right-2`}
              >
                <X className="size-4" aria-hidden />
              </button>
              <div className="absolute inset-x-2 bottom-2 flex items-center gap-1">
                {index === 0 && (
                  <span className="rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                    Cover
                  </span>
                )}
                <span className="flex-1" />
                {index > 0 && (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => move(index, index - 1)}
                    aria-label={`Move photo ${index + 1} earlier`}
                    className={ROUND_BUTTON}
                  >
                    <ChevronLeft className="size-4" aria-hidden />
                  </button>
                )}
                {index < photos.length - 1 && (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => move(index, index + 1)}
                    aria-label={`Move photo ${index + 1} later`}
                    className={ROUND_BUTTON}
                  >
                    <ChevronRight className="size-4" aria-hidden />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-ink-muted">
        JPEG, PNG or WebP, up to {PHOTO.maxBytes / (1024 * 1024)} MB each, and{' '}
        {MAX_BRANCH_PHOTOS} photos at most.
      </p>
    </PortalCard>
  );
}
