import { Prisma } from '@repo/db';

/**
 * Who a query runs for, as Postgres row-level security sees it. One or the
 * other, never both, so an admin can't also count as a restaurant's staff:
 *
 * - `userId`: a person. They reach their own membership, and an admin reaches
 *   every membership. Neither reaches the insight tables.
 * - `restaurantId`: a restaurant's staff, or a job working for it. They reach
 *   that restaurant's memberships, review vectors, mentions and insights.
 */
export type Caller =
  | { userId: string; restaurantId?: undefined }
  | { restaurantId: string; userId?: undefined };

/**
 * The statement that tells Postgres who is asking. `true` keeps it to the
 * current transaction, so the next user of a pooled connection starts with
 * nothing set.
 */
export function callerSql(caller: Caller): Prisma.Sql {
  const { userId, restaurantId } = caller;
  // Checked at runtime too: a job payload may be missing its ID, and an empty
  // caller would read nothing without saying why
  const ids = [userId, restaurantId].filter((id) => id !== undefined);
  if (ids.length !== 1 || typeof ids[0] !== 'string' || ids[0] === '') {
    throw new Error('A caller needs a userId or a restaurantId, not both');
  }
  return Prisma.sql`SELECT set_config('app.user_id', ${userId ?? ''}, true),
    set_config('app.restaurant_id', ${restaurantId ?? ''}, true)`;
}
