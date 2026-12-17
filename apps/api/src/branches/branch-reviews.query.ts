import { Prisma } from '@repo/db';
import type { Review, ReviewSort } from '@repo/contracts';
import { reviewAuthorName } from './review-author';

// Reviews on a branch page, read through VisibleReview (not deleted, not
// hidden) like every public review read

export interface ReviewRow {
  id: string;
  source: 'DINER' | 'IMPORT';
  authorName: string | null;
  userName: string | null;
  authorReviewCount: number | null;
  rating: number;
  body: string;
  createdAt: Date;
  replyBody: string | null;
  replyCreatedAt: Date | null;
  replyAuthorName: string | null;
}

export interface StarCountRow {
  rating: number;
  count: number;
}

const ORDER_BY: Record<ReviewSort, Prisma.Sql> = {
  recent: Prisma.sql`r."createdAt" DESC, r.id DESC`,
  highest: Prisma.sql`r.rating DESC, r."createdAt" DESC, r.id DESC`,
  lowest: Prisma.sql`r.rating ASC, r."createdAt" DESC, r.id DESC`,
};

// How many visible reviews gave each star rating
export function starCountsSql(branchId: string): Prisma.Sql {
  return Prisma.sql`
    SELECT rating, count(*)::int AS count
    FROM "VisibleReview"
    WHERE "branchId" = ${branchId}
    GROUP BY rating`;
}

export function reviewPageSql(
  branchId: string,
  sort: ReviewSort,
  page: number,
  pageSize: number,
): Prisma.Sql {
  return Prisma.sql`
    SELECT r.id, r.source::text AS source, r."authorName",
      u.name AS "userName",
      CASE WHEN r."userId" IS NULL THEN NULL ELSE (
        SELECT count(*)::int FROM "VisibleReview" v WHERE v."userId" = r."userId"
      ) END AS "authorReviewCount",
      r.rating, r.body, r."createdAt",
      rr.body AS "replyBody", rr."createdAt" AS "replyCreatedAt",
      ru.name AS "replyAuthorName"
    FROM "VisibleReview" r
    LEFT JOIN "User" u ON u.id = r."userId"
    LEFT JOIN "ReviewReply" rr
      ON rr."reviewId" = r.id AND rr."restaurantId" = r."restaurantId"
    LEFT JOIN "User" ru ON ru.id = rr."authorId"
    WHERE r."branchId" = ${branchId}
    ORDER BY ${ORDER_BY[sort]}
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;
}

// [1-star count, ..., 5-star count]
export function toStarCounts(rows: StarCountRow[]): number[] {
  const counts = [0, 0, 0, 0, 0];
  for (const row of rows) {
    if (row.rating >= 1 && row.rating <= 5) {
      counts[row.rating - 1] = row.count;
    }
  }
  return counts;
}

export function toReview(row: ReviewRow): Review {
  return {
    id: row.id,
    authorName: reviewAuthorName(row),
    authorReviewCount: row.authorReviewCount,
    rating: row.rating,
    body: row.body,
    createdAt: row.createdAt,
    reply:
      row.replyBody !== null && row.replyCreatedAt !== null
        ? {
            body: row.replyBody,
            createdAt: row.replyCreatedAt,
            authorName: firstName(row.replyAuthorName),
          }
        : null,
  };
}

function firstName(name: string | null): string | null {
  return name?.trim().split(/\s+/)[0] || null;
}
