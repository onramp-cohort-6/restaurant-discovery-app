import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, User, UserRole } from '@repo/db';
import {
  ADMIN_USERS_PAGE_SIZE,
  type AccountType,
  type AdminUserListQuery,
  type AdminUserListResponse,
  type AdminUserResponse,
} from '@repo/contracts';
import { SessionService } from '../auth/session.service';
import {
  fullName,
  nameContains,
  personNameSelect,
} from '../common/person-name';
import { escapeLike } from '../branches/branch-search.query';
import { OPEN_CLAIM_STATUSES } from '../claims/claims.constants';
import { assertActiveAdmin, lockClaimant } from '../claims/lock-claimant';
import { PrismaService } from '../database/prisma.service';

export const USER_NOT_FOUND = 'User not found.';
export const OWN_ACCOUNT =
  'You can’t suspend your own account or change its role. Ask another admin.';
export const WORKS_FOR_RESTAURANT =
  'This person works for a restaurant, so they can’t be an admin.';
export const HAS_OPEN_CLAIM =
  'This person has an ownership claim waiting for a decision. Decide it before making them an admin.';
export const SUSPENDED_ACCOUNT =
  'This account is suspended. Reinstate it before making it an admin.';

const userSelect = {
  id: true,
  ...personNameSelect,
  email: true,
  role: true,
  suspendedAt: true,
  memberships: {
    select: {
      role: true,
      restaurant: { select: { name: true } },
      branch: { select: { name: true } },
    },
    take: 1,
  },
  claims: {
    where: { status: { in: OPEN_CLAIM_STATUSES } },
    select: { restaurant: { select: { name: true } } },
    take: 1,
  },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;
type LockedAccount = Pick<User, 'role' | 'suspendedAt'>;

const OF_TYPE: Record<AccountType, Prisma.UserWhereInput> = {
  DINER: { role: 'MEMBER', memberships: { none: {} } },
  OWNER: { memberships: { some: { role: 'OWNER' } } },
  MANAGER: { memberships: { some: { role: 'MANAGER' } } },
  ADMIN: { role: 'SUPER_ADMIN' },
};

/** Every account, for the admin panel: find, suspend, give admin access */
@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  async findAll(
    adminId: string,
    { q, type, page }: AdminUserListQuery,
  ): Promise<AdminUserListResponse> {
    // As the admin: without it, row-level security would hide the memberships
    // and every owner and manager would show as a diner
    const db = this.prisma.actingAs({ userId: adminId });
    const where: Prisma.UserWhereInput = {
      ...(type && OF_TYPE[type]),
      ...(q && {
        OR: [
          nameContains(q),
          { email: { contains: escapeLike(q), mode: 'insensitive' } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      db.user.findMany({
        where,
        // The ID breaks ties, so a user can't repeat on the next page
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * ADMIN_USERS_PAGE_SIZE,
        take: ADMIN_USERS_PAGE_SIZE,
        select: userSelect,
      }),
      db.user.count({ where }),
    ]);

    return {
      items: rows.map(toAdminUser),
      total,
      page,
      pageSize: ADMIN_USERS_PAGE_SIZE,
    };
  }

  /**
   * Signs the user out everywhere and keeps them out. Their restaurant stays
   * claimed and public. Suspending twice is harmless: it ends the sessions
   * again, so a failed attempt can be repeated.
   */
  async suspend(adminId: string, userId: string): Promise<AdminUserResponse> {
    await this.changeAccount(adminId, userId, async (tx, account) => {
      if (account.suspendedAt) return;
      await tx.user.update({
        where: { id: userId },
        data: { suspendedAt: new Date() },
      });
    });
    // After the commit, so a sign-in in between can't outlive the suspension
    await this.sessions.deleteAllUserSessions(userId);
    this.logger.log(`Admin ${adminId} suspended user ${userId}`);
    return this.findOne(adminId, userId);
  }

  async reinstate(adminId: string, userId: string): Promise<AdminUserResponse> {
    await this.changeAccount(adminId, userId, async (tx, account) => {
      if (!account.suspendedAt) return;
      // Before the account opens again: a session left from a sign-in that
      // raced the suspension would otherwise work once more
      await this.sessions.deleteAllUserSessions(userId);
      await tx.user.update({
        where: { id: userId },
        data: { suspendedAt: null },
      });
    });
    this.logger.log(`Admin ${adminId} reinstated user ${userId}`);
    return this.findOne(adminId, userId);
  }

  /** Applies from the user's next request: AuthGuard reads the role each time */
  async setRole(
    adminId: string,
    userId: string,
    role: UserRole,
  ): Promise<AdminUserResponse> {
    await this.changeAccount(adminId, userId, async (tx, account) => {
      if (account.role === role) return;
      if (role === 'SUPER_ADMIN')
        await this.assertCanBeAdmin(tx, userId, account);
      await tx.user.update({ where: { id: userId }, data: { role } });
    });
    this.logger.log(`Admin ${adminId} set user ${userId}'s role to ${role}`);
    return this.findOne(adminId, userId);
  }

  /**
   * Runs a change to someone else's account with both accounts locked. The
   * admin is checked again under the lock: of two admins suspending each other
   * at once, the second finds itself suspended, so one always remains. The
   * lock on the user also keeps out a claim or a staff change in progress.
   */
  private async changeAccount(
    adminId: string,
    userId: string,
    change: (
      tx: Prisma.TransactionClient,
      account: LockedAccount,
    ) => Promise<void>,
  ): Promise<void> {
    if (adminId === userId) throw new ForbiddenException(OWN_ACCOUNT);
    await this.prisma.actingAs({ userId: adminId }).$transaction(async (tx) => {
      // Always in the same order, so two admins can't deadlock
      const locked = new Map<string, LockedAccount | undefined>();
      for (const id of [adminId, userId].sort()) {
        locked.set(id, await lockClaimant(tx, id));
      }
      assertActiveAdmin(locked.get(adminId));
      const account = locked.get(userId);
      if (!account) throw new NotFoundException(USER_NOT_FOUND);
      await change(tx, account);
    });
  }

  private async assertCanBeAdmin(
    tx: Prisma.TransactionClient,
    userId: string,
    account: LockedAccount,
  ): Promise<void> {
    if (account.suspendedAt) throw new ConflictException(SUSPENDED_ACCOUNT);
    const membership = await tx.membership.findFirst({
      where: { userId },
      select: { id: true },
    });
    if (membership) throw new ConflictException(WORKS_FOR_RESTAURANT);
    const claim = await tx.claim.findFirst({
      where: { claimantId: userId, status: { in: OPEN_CLAIM_STATUSES } },
      select: { id: true },
    });
    if (claim) throw new ConflictException(HAS_OPEN_CLAIM);
  }

  private async findOne(
    adminId: string,
    id: string,
  ): Promise<AdminUserResponse> {
    const user = await this.prisma
      .actingAs({ userId: adminId })
      .user.findUnique({
        where: { id },
        select: userSelect,
      });
    if (!user) throw new NotFoundException(USER_NOT_FOUND);
    return toAdminUser(user);
  }
}

function toAdminUser({
  memberships,
  claims,
  firstName,
  lastName,
  ...user
}: UserRow): AdminUserResponse {
  const membership = memberships[0];
  const claim = claims[0];
  return {
    ...user,
    name: fullName({ firstName, lastName }),
    membership: membership
      ? {
          role: membership.role,
          restaurantName: membership.restaurant.name,
          branchName: membership.branch?.name ?? null,
        }
      : null,
    openClaim: claim ? { restaurantName: claim.restaurant.name } : null,
  };
}
