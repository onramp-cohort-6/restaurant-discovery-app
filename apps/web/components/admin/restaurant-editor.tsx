'use client';

import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { useEditedRestaurant } from '@/hooks/use-admin-restaurants';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { BranchEditor } from '@/components/portal/branch-editor';
import { BranchesList } from '@/components/portal/branches-list';
import { adminEditor, EditorContext } from '@/components/portal/editor-context';
import { RestaurantSettings } from '@/components/portal/restaurant-settings';
import { Badge } from './admin-ui';

// An admin edits a restaurant with the owner portal's own editors
export function RestaurantEditor({ id }: { id: string }) {
  return (
    <EditorContext value={adminEditor(id)}>
      <RestaurantView id={id} />
    </EditorContext>
  );
}

export function AdminBranchEditor({
  restaurantId,
  branchId,
}: {
  restaurantId: string;
  branchId: string;
}) {
  return (
    <EditorContext value={adminEditor(restaurantId)}>
      <ImportNote />
      <BranchEditor id={branchId} />
    </EditorContext>
  );
}

function RestaurantView({ id }: { id: string }) {
  const { data, error, mutate } = useEditedRestaurant();
  if (error && !data) {
    return (
      <LoadError
        error={error}
        what="restaurant"
        onRetry={() => void mutate()}
      />
    );
  }
  if (!data) {
    return <Skeleton aria-busy className="h-[480px] rounded-[20px] bg-sand" />;
  }

  return (
    <>
      <header className="flex flex-col items-start gap-2">
        <Link
          href="/admin/restaurants"
          className="text-sm font-semibold text-terracotta underline underline-offset-2 hover:text-terracotta-dark"
        >
          ← Restaurants and owners
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[clamp(28px,4vw,40px)] leading-none font-bold tracking-[-0.02em]">
            {data.name}
          </h1>
          <Badge tone={data.claimed ? 'good' : 'neutral'}>
            {data.claimed ? 'Claimed' : 'Unclaimed'}
          </Badge>
        </div>
        {/* With no live branch, the public page answers 404 */}
        {data.branchCount > 0 && (
          <Link
            href={`/restaurants/${id}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"
          >
            View public page
            <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        )}
      </header>
      <ImportNote />
      <RestaurantSettings />
      <h2 className="font-display text-2xl font-bold">Branches</h2>
      <BranchesList />
    </>
  );
}

function ImportNote() {
  const { data } = useEditedRestaurant();
  if (!data?.overwrittenByImport) return null;
  return (
    <p
      role="note"
      className="rounded-[20px] border border-line bg-[#FBEBD3] p-5 text-[15px] text-[#8A5A00]"
    >
      <span className="font-semibold">
        The next import can undo your edits.
      </span>{' '}
      This listing was imported and nobody has claimed it, so an import puts
      back its own details, hours and price. Removed tags, photos and the logo
      are kept.
    </p>
  );
}
