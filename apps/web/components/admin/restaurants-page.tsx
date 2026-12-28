'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import type { AdminRestaurantListItem } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useAdminRestaurants } from '@/hooks/use-admin-restaurants';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { PickMenu } from '@/components/discover/pick-menu';
import { SECONDARY_BUTTON } from '@/components/portal/portal-ui';
import {
  AdminListHeader,
  AdminTable,
  Badge,
  CELL,
  Pager,
  SearchBox,
  useLastPage,
} from './admin-ui';

const TITLE_ID = 'admin-restaurants-title';

const CLAIMED_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'true', label: 'Claimed' },
  { value: 'false', label: 'Unclaimed' },
];

const COLUMNS = [
  { title: 'Restaurant' },
  { title: 'Branches' },
  { title: 'Owner' },
  { title: 'Last import change' },
  { title: 'Actions', srOnly: true },
];

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

// "Admin · Restaurants and owners", design Option A. The shell shows its
// pages to admins only, so there is a user here.
export function RestaurantsPage() {
  const { user } = useUser();
  // The key gives another account its own list, from page 1
  return user ? <RestaurantsList key={user.id} adminId={user.id} /> : null;
}

function RestaurantsList({ adminId }: { adminId: string }) {
  const [q, setQ] = useState('');
  const [claimed, setClaimed] = useState('all');
  const [page, setPage] = useState(1);
  const { data, error, isLoading, mutate } = useAdminRestaurants(adminId, {
    q,
    claimed: claimed === 'all' ? undefined : claimed === 'true',
    page,
  });
  const pages = useLastPage(isLoading ? undefined : data, page, setPage);
  const search = useCallback((next: string) => {
    setQ(next);
    setPage(1);
  }, []);

  return (
    <>
      <AdminListHeader
        titleId={TITLE_ID}
        title="Restaurants and owners"
        eyebrow={
          data
            ? `${count(data.total, 'restaurant', 'restaurants')} · ${count(data.branchTotal, 'branch', 'branches')}`
            : ' '
        }
      >
        <SearchBox
          label="Find a restaurant"
          placeholder="Name, branch or owner"
          onSearch={search}
        />
        <PickMenu
          label="Show"
          value={claimed}
          options={CLAIMED_FILTERS}
          onChange={(next) => {
            setClaimed(next);
            setPage(1);
          }}
          className="min-h-11 w-36"
        />
      </AdminListHeader>

      <p className="text-[15px] text-ink-muted">
        You can edit any restaurant or branch, claimed or not. Owners’ analytics
        and insights are not visible here.
      </p>

      {error ? (
        <LoadError error={error} what="list" onRetry={() => mutate()} />
      ) : !data ? (
        <Skeleton aria-busy className="h-96 rounded-[20px] bg-sand" />
      ) : data.items.length === 0 ? (
        <p className="rounded-[20px] border border-line bg-white p-6 text-ink-muted">
          No restaurants match.
        </p>
      ) : (
        <AdminTable labelledBy={TITLE_ID} columns={COLUMNS}>
          {data.items.map((restaurant) => (
            <RestaurantRow key={restaurant.id} restaurant={restaurant} />
          ))}
        </AdminTable>
      )}

      {data && <Pager page={page} pages={pages} onPage={setPage} />}
    </>
  );
}

function RestaurantRow({
  restaurant,
}: {
  restaurant: AdminRestaurantListItem;
}) {
  const { branchCount, archivedBranchCount, lastImport } = restaurant;
  return (
    <tr className="border-b border-line last:border-0">
      <td className={CELL}>
        <span className="flex flex-col">
          {/* With no live branch, the public page answers 404 */}
          {branchCount > 0 ? (
            <Link
              href={`/restaurants/${restaurant.id}`}
              className="font-semibold hover:text-terracotta"
            >
              {restaurant.name}
            </Link>
          ) : (
            <span className="font-semibold">{restaurant.name}</span>
          )}
          <span className="text-xs text-ink-muted">{restaurant.cuisine}</span>
        </span>
      </td>
      <td className={CELL}>
        {branchCount}
        {archivedBranchCount > 0 && (
          <span className="text-ink-muted">
            {' '}
            + {archivedBranchCount} archived
          </span>
        )}
      </td>
      <td className={CELL}>
        <Owner restaurant={restaurant} />
      </td>
      <td className={`${CELL} text-ink-muted`}>
        {lastImport ? (
          <>
            {formatDate(lastImport.at)}
            {lastImport.skippedAsClaimed && ' · owner’s edits kept'}
          </>
        ) : (
          '—'
        )}
      </td>
      <td className={`${CELL} text-right`}>
        <Link
          href={`/admin/restaurants/${restaurant.id}`}
          aria-label={`Edit ${restaurant.name}`}
          className={cn(SECONDARY_BUTTON, 'min-h-9 px-5 text-sm')}
        >
          Edit
        </Link>
      </td>
    </tr>
  );
}

function Owner({ restaurant }: { restaurant: AdminRestaurantListItem }) {
  const { owner, claimedAt, openClaims } = restaurant;
  if (owner) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span className="flex flex-col">
          {owner.name}
          <span className="text-xs text-ink-muted">{owner.email}</span>
        </span>
        {owner.suspended && <Badge tone="bad">Suspended</Badge>}
      </span>
    );
  }
  // The owner's account was deleted
  if (claimedAt) return <Badge tone="bad">Claimed · no owner</Badge>;
  if (openClaims === 0) return <Badge tone="neutral">Unclaimed</Badge>;
  return (
    <Link href="/admin/claims" className="hover:underline">
      <Badge tone="waiting">
        Unclaimed · {count(openClaims, 'claim', 'claims')} open
      </Badge>
    </Link>
  );
}
