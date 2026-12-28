'use client';

import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { AccountType, AdminUserResponse } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useAdminUserActions, useAdminUsers } from '@/hooks/use-admin-users';
import { formatDate } from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { PickMenu } from '@/components/discover/pick-menu';
import {
  AdminListHeader,
  AdminTable,
  Badge,
  CELL,
  Pager,
  SearchBox,
  useLastPage,
} from './admin-ui';
import { UserActionDialog, type UserAction } from './user-action-dialog';

const TITLE_ID = 'admin-users-title';

const TYPE_LABELS: Record<AccountType, string> = {
  DINER: 'Diner',
  OWNER: 'Business owner',
  MANAGER: 'Branch manager',
  ADMIN: 'Admin',
};
const TYPE_FILTERS = [
  { value: 'ALL', label: 'All roles' },
  ...Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label })),
];

const COLUMNS = [
  { title: 'User' },
  { title: 'Role' },
  { title: 'Restaurant' },
  { title: 'Status' },
  { title: 'Actions', srOnly: true },
];

const accountType = (user: AdminUserResponse): AccountType =>
  user.role === 'SUPER_ADMIN' ? 'ADMIN' : (user.membership?.role ?? 'DINER');

// "Admin · Users", design Option A, except that a role isn't picked from a
// menu: owners come from approved claims and managers from the owner's staff
// page, so an admin only gives or removes admin access. The shell shows its
// pages to admins only, so there is a user here.
export function UsersPage() {
  const { user } = useUser();
  // The key gives another account its own list, from page 1
  return user ? <UsersList key={user.id} adminId={user.id} /> : null;
}

function UsersList({ adminId }: { adminId: string }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('ALL');
  const [page, setPage] = useState(1);
  const { data, error, isLoading, mutate } = useAdminUsers(adminId, {
    q,
    type: type === 'ALL' ? undefined : (type as AccountType),
    page,
  });
  const pages = useLastPage(isLoading ? undefined : data, page, setPage);
  const search = useCallback((next: string) => {
    setQ(next);
    setPage(1);
  }, []);

  const actions = useAdminUserActions();
  const [asked, setAsked] = useState<{
    user: AdminUserResponse;
    action: UserAction;
  } | null>(null);
  // A cancelled dialog gives focus back to the button that opened it. After a
  // change the list reloads and replaces that button a moment later, so the
  // heading takes focus instead
  const opener = useRef<HTMLButtonElement | null>(null);
  const changed = useRef(false);
  const returnFocus = (event: Event) => {
    event.preventDefault();
    if (!changed.current && opener.current?.isConnected) opener.current.focus();
    else document.getElementById(TITLE_ID)?.focus();
    changed.current = false;
  };

  const run = async (user: AdminUserResponse, action: UserAction) => {
    changed.current = true;
    switch (action) {
      case 'suspend':
        await actions.suspend(user.id);
        toast.success(`${user.name} is suspended and signed out.`);
        break;
      case 'reinstate':
        await actions.reinstate(user.id);
        toast.success(`${user.name} can sign in again.`);
        break;
      case 'make-admin':
        await actions.setRole(user.id, { role: 'SUPER_ADMIN' });
        toast.success(`${user.name} is now an admin.`);
        break;
      case 'remove-admin':
        await actions.setRole(user.id, { role: 'MEMBER' });
        toast.success(`${user.name} is no longer an admin.`);
    }
  };

  return (
    <>
      <AdminListHeader
        titleId={TITLE_ID}
        title="Users"
        eyebrow={
          data
            ? `${data.total} ${data.total === 1 ? 'account' : 'accounts'}`
            : ' '
        }
      >
        <SearchBox
          label="Find a user"
          placeholder="Name or email"
          onSearch={search}
        />
        <PickMenu
          label="Role"
          value={type}
          options={TYPE_FILTERS}
          onChange={(next) => {
            setType(next);
            setPage(1);
          }}
          className="min-h-11 w-44"
        />
      </AdminListHeader>

      {error ? (
        <LoadError error={error} what="list" onRetry={() => mutate()} />
      ) : !data ? (
        <Skeleton aria-busy className="h-96 rounded-[20px] bg-sand" />
      ) : data.items.length === 0 ? (
        <p className="rounded-[20px] border border-line bg-white p-6 text-ink-muted">
          No users match.
        </p>
      ) : (
        <AdminTable labelledBy={TITLE_ID} columns={COLUMNS}>
          {data.items.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              isSelf={user.id === adminId}
              onAsk={(action, button) => {
                opener.current = button;
                setAsked({ user, action });
              }}
            />
          ))}
        </AdminTable>
      )}

      {data && <Pager page={page} pages={pages} onPage={setPage} />}

      {asked && (
        <UserActionDialog
          user={asked.user}
          action={asked.action}
          run={() => run(asked.user, asked.action)}
          onClose={() => setAsked(null)}
          onCloseAutoFocus={returnFocus}
        />
      )}
    </>
  );
}

const ACTION_LABELS: Record<UserAction, string> = {
  suspend: 'Suspend',
  reinstate: 'Reinstate',
  'make-admin': 'Make admin',
  'remove-admin': 'Remove admin',
};

// The API checks the same rules; a button that would be refused isn't shown
function actionsFor(user: AdminUserResponse): UserAction[] {
  if (user.role === 'SUPER_ADMIN') {
    return ['remove-admin', user.suspendedAt ? 'reinstate' : 'suspend'];
  }
  if (user.suspendedAt) return ['reinstate'];
  return user.membership || user.openClaim
    ? ['suspend']
    : ['make-admin', 'suspend'];
}

function UserRow({
  user,
  isSelf,
  onAsk,
}: {
  user: AdminUserResponse;
  isSelf: boolean;
  onAsk: (action: UserAction, button: HTMLButtonElement) => void;
}) {
  return (
    <tr className="border-b border-line last:border-0">
      <td className={CELL}>
        <span className="flex flex-col">
          <span className="font-semibold">{user.name}</span>
          <span className="text-xs text-ink-muted">{user.email}</span>
        </span>
      </td>
      <td className={CELL}>{TYPE_LABELS[accountType(user)]}</td>
      <td className={CELL}>{workplace(user)}</td>
      <td className={CELL}>
        {user.suspendedAt ? (
          <span className="flex flex-col items-start gap-1">
            <Badge tone="bad">Suspended</Badge>
            <span className="text-xs text-ink-muted">
              since {formatDate(user.suspendedAt)}
            </span>
          </span>
        ) : (
          <Badge tone="good">Active</Badge>
        )}
      </td>
      <td className={`${CELL} text-right`}>
        {isSelf ? (
          <span className="text-ink-muted">You</span>
        ) : (
          <span className="inline-flex gap-4">
            {actionsFor(user).map((action) => (
              <button
                key={action}
                type="button"
                aria-label={`${ACTION_LABELS[action]}: ${user.name}`}
                onClick={(event) => onAsk(action, event.currentTarget)}
                className="min-h-9 font-semibold whitespace-nowrap text-terracotta hover:text-terracotta-dark"
              >
                {ACTION_LABELS[action]}
              </button>
            ))}
          </span>
        )}
      </td>
    </tr>
  );
}

function workplace({ membership, openClaim }: AdminUserResponse): string {
  if (membership) {
    const { restaurantName, branchName } = membership;
    if (!branchName) return restaurantName;
    // Most branches repeat the restaurant's name: "Cedar & Thyme Hamra"
    return branchName.startsWith(restaurantName)
      ? branchName
      : `${restaurantName} · ${branchName}`;
  }
  return openClaim ? `Claim open: ${openClaim.restaurantName}` : '—';
}
