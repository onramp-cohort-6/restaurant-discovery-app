import { ConflictException, NotFoundException } from '@nestjs/common';
import type { TenantPrismaClient } from '../database/prisma.service';

/** A tenant client, or a transaction on one */
export type TenantTx = Pick<TenantPrismaClient, 'branch'>;

export const BRANCH_NOT_FOUND = 'Branch not found.';
export const BRANCH_ARCHIVED =
  'This branch is archived. Restore it before editing it.';

/**
 * Locks a live branch's row (by touching `updatedAt`) at the start of a
 * transaction that edits it, so edits to one branch run one at a time. Answers
 * 404 for a branch outside the caller's reach and 409 for an archived one.
 */
export async function lockEditableBranch(
  tx: TenantTx,
  branchId: string,
): Promise<void> {
  const { count } = await tx.branch.updateMany({
    where: { id: branchId, archivedAt: null },
    data: { updatedAt: new Date() },
  });
  if (count === 0) {
    const branch = await tx.branch.findUnique({
      where: { id: branchId },
      select: { id: true },
    });
    throw branch
      ? new ConflictException(BRANCH_ARCHIVED)
      : new NotFoundException(BRANCH_NOT_FOUND);
  }
}

/** The same 404 and 409 as lockEditableBranch, without taking the lock */
export async function assertEditableBranch(
  db: TenantTx,
  branchId: string,
): Promise<void> {
  const branch = await db.branch.findUnique({
    where: { id: branchId },
    select: { archivedAt: true },
  });
  if (!branch) throw new NotFoundException(BRANCH_NOT_FOUND);
  if (branch.archivedAt) throw new ConflictException(BRANCH_ARCHIVED);
}
