import { ForbiddenException } from '@nestjs/common';
import type { Prisma, User } from '@repo/db';

export const NO_LONGER_ADMIN = 'You no longer have admin access.';

/**
 * Locks the claimant's account until the transaction ends, so submitting a
 * claim and approving another one for the same person can't overlap. The staff
 * page takes it too before giving someone a membership. Always lock the
 * restaurant first, then the claimant, then touch claims: a different order can
 * deadlock.
 *
 * NO KEY UPDATE, not UPDATE: these locks still wait for each other, but not
 * for the KEY SHARE that saving a row pointing at the account takes, such as
 * their review. That write holds a branch the staff page may be waiting for.
 */
export async function lockClaimant(
  tx: Prisma.TransactionClient,
  claimantId: string,
): Promise<Pick<User, 'role' | 'suspendedAt'> | undefined> {
  const [claimant] = await tx.$queryRaw<
    Pick<User, 'role' | 'suspendedAt'>[]
  >`SELECT "role", "suspendedAt" FROM "User" WHERE "id" = ${claimantId} FOR NO KEY UPDATE`;
  return claimant;
}

/**
 * Checks an admin's own account, once locked: they may have been suspended or
 * demoted since the request came in. Row-level security would then hide the
 * memberships a rule depends on, and the rule would pass.
 */
export function assertActiveAdmin(
  admin: Pick<User, 'role' | 'suspendedAt'> | undefined,
): void {
  if (admin?.role !== 'SUPER_ADMIN' || admin.suspendedAt) {
    throw new ForbiddenException(NO_LONGER_ADMIN);
  }
}
