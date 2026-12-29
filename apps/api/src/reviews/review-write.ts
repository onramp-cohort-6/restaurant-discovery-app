import type { Branch, Prisma, Review } from '@repo/db';
import { beirutMonthStart } from '../branches/beirut-clock';

// The steps every review write shares: writing, editing and deleting, and
// hiding once moderation lands. They run in one transaction, in this order:
// lockBranch(), the change itself, deleteOutputFrom() unless the review is new,
// then recalculateRating(). See "Data rules" in CLAUDE.md for why.

export type LockedBranch = Pick<Branch, 'id' | 'restaurantId' | 'archivedAt'>;

/** What the shared steps need to know about the review that changed. */
export type ChangedReview = Pick<
  Review,
  'id' | 'branchId' | 'restaurantId' | 'createdAt'
>;

/**
 * Locks the branch until the transaction ends. Always first: the jobs that save
 * AI output take the same lock, and two reviews of one branch then wait for each
 * other, so neither the 7-day check nor the rating can miss the other one.
 */
export async function lockBranch(
  tx: Prisma.TransactionClient,
  branchId: string,
): Promise<LockedBranch | undefined> {
  const [branch] = await tx.$queryRaw<LockedBranch[]>`
    SELECT "id", "restaurantId", "archivedAt" FROM "Branch"
    WHERE "id" = ${branchId}
    FOR UPDATE`;
  return branch;
}

/**
 * Deletes the stored AI output that could quote the review: the branch's
 * summary, its vector (built from the summary) and the insight for the month
 * the review was posted. Jobs write them again from the reviews left.
 */
export async function deleteOutputFrom(
  tx: Prisma.TransactionClient,
  { branchId, restaurantId, createdAt }: ChangedReview,
): Promise<void> {
  const where = { branchId, restaurantId };
  await tx.reviewSummary.deleteMany({ where });
  await tx.branchEmbedding.deleteMany({ where });
  // Through a database function: row-level security hides insights from the
  // diner or admin changing the review, so a plain delete would remove nothing
  const month = beirutMonthStart(createdAt).toISOString().slice(0, 10);
  await tx.$executeRaw`SELECT clear_branch_insight(${branchId}, ${restaurantId}, ${month}::date)`;
}

/**
 * After an edit: what was read from the old text no longer holds. Deletes the
 * review's mentions and vector, through a function as above.
 */
export async function deleteAnalysisOf(
  tx: Prisma.TransactionClient,
  { id: reviewId, restaurantId }: ChangedReview,
): Promise<void> {
  await tx.$executeRaw`SELECT clear_review_analysis(${reviewId}, ${restaurantId})`;
}

/**
 * Works the branch's rating out again from its visible reviews, never by adding
 * or subtracting, so it can't drift. No review left means no rating.
 */
export async function recalculateRating(
  tx: Prisma.TransactionClient,
  { id, restaurantId }: Pick<Branch, 'id' | 'restaurantId'>,
): Promise<void> {
  await tx.$executeRaw`
    UPDATE "Branch"
    SET "ratingAvg" = visible."average", "ratingCount" = visible."count"
    FROM (
      SELECT ROUND(AVG("rating")::numeric, 1)::float8 AS "average",
             COUNT(*)::int AS "count"
      FROM "VisibleReview"
      WHERE "branchId" = ${id} AND "restaurantId" = ${restaurantId}
    ) AS visible
    WHERE "Branch"."id" = ${id} AND "Branch"."restaurantId" = ${restaurantId}`;
}
