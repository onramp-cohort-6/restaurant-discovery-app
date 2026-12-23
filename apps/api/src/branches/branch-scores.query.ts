import { Prisma } from '@repo/db';
import type { BranchScores } from '@repo/contracts';

// The Food, Service, Value and Quiet averages on a branch page, from its
// visible reviews. Each rating is optional, so each score has its own count.

// With fewer ratings than this a score is left out: it says little yet
export const MIN_RATINGS_PER_SCORE = 5;

export interface BranchScoresRow {
  foodAverage: number | null;
  foodCount: number;
  serviceAverage: number | null;
  serviceCount: number;
  valueAverage: number | null;
  valueCount: number;
  quietAverage: number | null;
  quietCount: number;
}

// AVG and COUNT skip the reviews that left a rating out
export function branchScoresSql(branchId: string): Prisma.Sql {
  return Prisma.sql`
    SELECT
      ROUND(AVG("foodRating")::numeric, 1)::float8 AS "foodAverage",
      COUNT("foodRating")::int AS "foodCount",
      ROUND(AVG("serviceRating")::numeric, 1)::float8 AS "serviceAverage",
      COUNT("serviceRating")::int AS "serviceCount",
      ROUND(AVG("valueRating")::numeric, 1)::float8 AS "valueAverage",
      COUNT("valueRating")::int AS "valueCount",
      ROUND(AVG("quietRating")::numeric, 1)::float8 AS "quietAverage",
      COUNT("quietRating")::int AS "quietCount"
    FROM "VisibleReview"
    WHERE "branchId" = ${branchId}`;
}

export function toBranchScores(row: BranchScoresRow): BranchScores {
  return {
    food: toScore(row.foodAverage, row.foodCount),
    service: toScore(row.serviceAverage, row.serviceCount),
    value: toScore(row.valueAverage, row.valueCount),
    quiet: toScore(row.quietAverage, row.quietCount),
  };
}

function toScore(average: number | null, count: number) {
  return average === null || count < MIN_RATINGS_PER_SCORE
    ? null
    : { average, count };
}
