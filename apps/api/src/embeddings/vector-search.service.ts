import { Injectable } from '@nestjs/common';
import { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from '../ai/ai.constants';
import { toVectorLiteral } from './vector-literal';

/**
 * Every vector search names what it may read:
 * - `public`: branch vectors across all restaurants (diner search)
 * - `restaurant`: one restaurant's review vectors, visible reviews only
 */
export type VectorSearchScope =
  { kind: 'public' } | { kind: 'restaurant'; restaurantId: string };

export interface VectorSearchOptions {
  /** How many to return, nearest first. At most 100. */
  limit: number;
  /**
   * Rank only these: branch IDs in the public scope, review IDs in the
   * restaurant scope. AI search passes the branches its SQL filters matched.
   */
  ids?: string[];
}

export interface VectorMatch {
  /** The branch ID (public scope) or the review ID (restaurant scope) */
  id: string;
  /** Cosine distance: 0 is identical, 2 is opposite */
  distance: number;
}

// Written into the SQL as a constant, or Postgres won't use the HNSW index
// (it is partial: WHERE "model" = 'text-embedding-3-small')
const MODEL = Prisma.raw(`'${EMBEDDING_MODEL.replace(/'/g, "''")}'`);
const MAX_LIMIT = 100;

/**
 * The only way to run a vector search. Takes a query vector from
 * AiService.embed() (pass a short timeout when someone is waiting).
 */
@Injectable()
export class VectorSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    scope: VectorSearchScope,
    vector: number[],
    { limit, ids }: VectorSearchOptions,
  ): Promise<VectorMatch[]> {
    const where = this.scopeFilter(scope);
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
      throw new Error(`limit must be between 1 and ${MAX_LIMIT}.`);
    }
    if (vector.length !== EMBEDDING_DIMENSIONS) {
      throw new Error(`A query vector has ${EMBEDDING_DIMENSIONS} numbers.`);
    }
    if (ids?.length === 0) return [];

    const query = Prisma.sql`${toVectorLiteral(vector)}::vector`;
    const onlyIds = ids
      ? Prisma.sql`AND e.${Prisma.raw(scope.kind === 'public' ? '"branchId"' : '"reviewId"')} = ANY(${ids}::text[])`
      : Prisma.empty;

    const select =
      scope.kind === 'public'
        ? Prisma.sql`
            SELECT e."branchId" AS id, e."embedding" <=> ${query} AS distance
            FROM "BranchEmbedding" e
            JOIN "Branch" b ON b."id" = e."branchId" AND b."archivedAt" IS NULL
            WHERE e."model" = ${MODEL} ${onlyIds}
            ORDER BY e."embedding" <=> ${query}
            LIMIT ${limit}`
        : Prisma.sql`
            SELECT e."reviewId" AS id, e."embedding" <=> ${query} AS distance
            FROM "ReviewEmbedding" e
            JOIN "VisibleReview" r ON r."id" = e."reviewId"
            WHERE e."model" = ${MODEL} AND ${where} ${onlyIds}
            ORDER BY e."embedding" <=> ${query}
            LIMIT ${limit}`;

    // The HNSW index looks at the nearest 40 vectors and filters afterwards,
    // so a filter could leave fewer results than asked for. Iterative scans
    // (pgvector 0.8) keep reading until the limit is met, in exact order.
    const db =
      scope.kind === 'public'
        ? this.prisma
        : this.prisma.actingAs({ restaurantId: scope.restaurantId });
    const rows = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL hnsw.iterative_scan = strict_order`;
      return tx.$queryRaw<VectorMatch[]>(select);
    });
    return rows.map(({ id, distance }) => ({ id, distance: Number(distance) }));
  }

  private scopeFilter(scope: VectorSearchScope): Prisma.Sql {
    // Checked at runtime too: a call from JavaScript, or a cast, can get past
    // the types
    if (scope?.kind === 'public') return Prisma.empty;
    if (
      scope?.kind === 'restaurant' &&
      typeof scope.restaurantId === 'string' &&
      scope.restaurantId !== ''
    ) {
      return Prisma.sql`e."restaurantId" = ${scope.restaurantId}`;
    }
    throw new Error(
      'vectorSearch needs a scope: public, or one restaurant by its ID.',
    );
  }
}
