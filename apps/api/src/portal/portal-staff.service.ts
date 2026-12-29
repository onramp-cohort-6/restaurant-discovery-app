import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@repo/db';
import type {
  PortalStaffAddRequest,
  PortalStaffResponse,
} from '@repo/contracts';
import type { TenantMembership } from '../auth/membership.service';
import { OPEN_CLAIM_STATUSES } from '../claims/claims.constants';
import { lockClaimant } from '../claims/lock-claimant';
import { fullName, personNameSelect } from '../common/person-name';
import { PrismaService } from '../database/prisma.service';
import { BRANCH_NOT_FOUND } from './editable-branch';

export const NO_ACCOUNT =
  'No Tawla account uses this email. Ask them to sign up first.';
export const ACCOUNT_SUSPENDED =
  'This account is suspended, so it can’t be added.';
export const ACCOUNT_IS_ADMIN = 'An admin account can’t work for a restaurant.';
export const ALREADY_ON_STAFF =
  'This person already works for your restaurant.';
export const WORKS_ELSEWHERE =
  'This person already works for another restaurant.';
export const HAS_OPEN_CLAIM =
  'This person has an ownership claim waiting for a decision, so they can’t be added yet.';
export const STAFF_BRANCH_ARCHIVED =
  'This branch is archived. Restore it before giving it a manager.';
export const STAFF_NOT_FOUND = 'This person isn’t on your staff.';
export const OWNER_FIXED = 'The owner can’t be moved or removed.';

/**
 * The restaurant's staff, managed by its owner. Adding and moving a manager
 * need row locks, which take raw SQL, so those transactions run on
 * actingAs({ restaurantId }) with restaurantId in every where clause. They lock the
 * restaurant, then the person, like claims do: archiving a branch, submitting
 * or approving a claim, and another restaurant adding the same person all wait.
 */
@Injectable()
export class PortalStaffService {
  constructor(private readonly prisma: PrismaService) {}

  async list(membership: TenantMembership): Promise<PortalStaffResponse> {
    const staff = await this.prisma.forTenant(membership).membership.findMany({
      select: {
        id: true,
        role: true,
        user: { select: { ...personNameSelect, email: true } },
        branch: { select: { id: true, name: true } },
      },
      // The enum's order: OWNER comes before MANAGER
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });
    return {
      items: staff.map(({ user, ...rest }) => ({
        ...rest,
        name: fullName(user),
        email: user.email,
      })),
    };
  }

  /**
   * Makes an existing account the manager of one branch. An account that never
   * signed in (`isConfirmed` false) is accepted: signing in confirms it, and
   * takes a link sent to that very email.
   */
  async add(
    membership: TenantMembership,
    { email, branchId }: PortalStaffAddRequest,
  ): Promise<PortalStaffResponse> {
    const { restaurantId } = membership;
    await this.prisma.actingAs({ restaurantId }).$transaction(async (tx) => {
      await this.lockRestaurant(tx, restaurantId);
      await this.assertOpenBranch(tx, restaurantId, branchId);

      const user = await tx.user.findUnique({
        where: { email },
        select: { id: true },
      });
      const account = user && (await lockClaimant(tx, user.id));
      if (!user || !account) throw new NotFoundException(NO_ACCOUNT);
      if (account.role !== 'MEMBER') {
        throw new ConflictException(ACCOUNT_IS_ADMIN);
      }
      if (account.suspendedAt) throw new ConflictException(ACCOUNT_SUSPENDED);

      const onStaff = await tx.membership.findFirst({
        where: { userId: user.id, restaurantId },
        select: { id: true },
      });
      if (onStaff) throw new ConflictException(ALREADY_ON_STAFF);
      if (await this.hasMembership(tx, user.id)) {
        throw new ConflictException(WORKS_ELSEWHERE);
      }
      // Its approval would be refused for as long as they are a manager
      const openClaim = await tx.claim.findFirst({
        where: { claimantId: user.id, status: { in: OPEN_CLAIM_STATUSES } },
        select: { id: true },
      });
      if (openClaim) throw new ConflictException(HAS_OPEN_CLAIM);

      await tx.membership.create({
        data: { userId: user.id, restaurantId, role: 'MANAGER', branchId },
      });
    });
    return this.list(membership);
  }

  /** Applies from the manager's next request: AuthGuard reads the membership */
  async move(
    membership: TenantMembership,
    staffId: string,
    branchId: string,
  ): Promise<PortalStaffResponse> {
    const { restaurantId } = membership;
    await this.prisma.actingAs({ restaurantId }).$transaction(async (tx) => {
      await this.lockRestaurant(tx, restaurantId);
      const staff = await tx.membership.findFirst({
        where: { id: staffId, restaurantId },
        select: { role: true, userId: true },
      });
      if (!staff) throw new NotFoundException(STAFF_NOT_FOUND);
      if (staff.role === 'OWNER') throw new ForbiddenException(OWNER_FIXED);
      await this.assertOpenBranch(tx, restaurantId, branchId);
      await lockClaimant(tx, staff.userId);

      const { count } = await tx.membership.updateMany({
        where: { id: staffId, restaurantId, role: 'MANAGER' },
        data: { branchId },
      });
      // Removed since it was read: removing doesn't wait for the locks
      if (count === 0) throw new NotFoundException(STAFF_NOT_FOUND);
    });
    return this.list(membership);
  }

  /** Ends the job, not the account: they stay a diner */
  async remove(
    membership: TenantMembership,
    staffId: string,
  ): Promise<PortalStaffResponse> {
    const db = this.prisma.forTenant(membership);
    const { count } = await db.membership.deleteMany({
      where: { id: staffId, role: 'MANAGER' },
    });
    if (count === 0) {
      const staff = await db.membership.findUnique({
        where: { id: staffId },
        select: { id: true },
      });
      throw staff
        ? new ForbiddenException(OWNER_FIXED)
        : new NotFoundException(STAFF_NOT_FOUND);
    }
    return this.list(membership);
  }

  // A person holds one membership across all restaurants, but row-level security
  // shows an owner their own staff only. This database function sees them all
  // and answers yes or no.
  private async hasMembership(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<boolean> {
    const [row] = await tx.$queryRaw<
      [{ found: boolean }]
    >`SELECT has_membership(${userId}) AS found`;
    return row.found;
  }

  // Archiving checks for a manager under this lock, so neither can miss the
  // other. NO KEY UPDATE, not UPDATE: a review write holds the branch and then
  // needs KEY SHARE on this row, while a new manager needs KEY SHARE on the
  // branch, so UPDATE would make the two wait on each other (a deadlock).
  private async lockRestaurant(
    tx: Prisma.TransactionClient,
    restaurantId: string,
  ): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "Restaurant" WHERE "id" = ${restaurantId} FOR NO KEY UPDATE`;
  }

  private async assertOpenBranch(
    tx: Prisma.TransactionClient,
    restaurantId: string,
    branchId: string,
  ): Promise<void> {
    const branch = await tx.branch.findFirst({
      where: { id: branchId, restaurantId },
      select: { archivedAt: true },
    });
    if (!branch) throw new NotFoundException(BRANCH_NOT_FOUND);
    if (branch.archivedAt) throw new ConflictException(STAFF_BRANCH_ARCHIVED);
  }
}
