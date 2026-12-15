import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@repo/db';
import {
  BRANCH_REVIEW_PAGE_SIZE,
  BRANCH_SEARCH_PAGE_SIZE,
  type BranchCard,
  type BranchResponse,
  type BranchReviewListQuery,
  type BranchReviewListResponse,
  type BranchSearchQuery,
  type BranchSearchResponse,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { beirutClock } from './beirut-clock';
import {
  branchCardSelect,
  openingHoursSelect,
  toBranchCard,
} from './branch-card';
import {
  buildBranchSearchSql,
  KEYWORD_SIMILARITY_THRESHOLD,
  type BranchSearchRow,
} from './branch-search.query';
import { openUntil } from './opening-hours';
import { reviewAuthorName } from './review-author';

interface ReviewRow {
  id: string;
  rating: number;
  body: string;
  authorName: string | null;
  userName: string | null;
  createdAt: Date;
  editedAt: Date | null;
  replyBody: string | null;
  replyCreatedAt: Date | null;
}

const REVIEW_ORDER = {
  recent: Prisma.sql`v."createdAt" DESC`,
  highest: Prisma.sql`v.rating DESC, v."createdAt" DESC`,
  lowest: Prisma.sql`v.rating ASC, v."createdAt" DESC`,
} satisfies Record<BranchReviewListQuery['sort'], Prisma.Sql>;

// Branches, opening hours, tags, reviews and replies are public tenant data:
// diners read them across restaurants, so these queries aren't scoped to one
// restaurantId. Archived branches are hidden everywhere.
@Injectable()
export class BranchesService {
  private readonly logger = new Logger(BranchesService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Public browse and filter. `now` is a parameter so tests can fix the clock
  // for "open now".
  async search(
    query: BranchSearchQuery,
    now: Date = new Date(),
  ): Promise<BranchSearchResponse> {
    const pageSize = BRANCH_SEARCH_PAGE_SIZE;
    const sql = buildBranchSearchSql(query, beirutClock(now), pageSize);

    const { total, rows } = await this.prisma.$transaction(async (tx) => {
      if (query.q) {
        // Local to this transaction, so other queries keep Postgres's default
        await tx.$queryRaw`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(KEYWORD_SIMILARITY_THRESHOLD)}, true)`;
      }
      const [{ total }] = await tx.$queryRaw<[{ total: number }]>(sql.count);
      const rows = total ? await tx.$queryRaw<BranchSearchRow[]>(sql.page) : [];
      return { total, rows };
    });

    const items = await this.loadCards(rows);
    this.logger.debug(
      `Search matched ${total} branches, returning ${items.length}`,
    );
    return { items, total, page: query.page, pageSize };
  }

  // The branch page
  async findOne(id: string, now: Date = new Date()): Promise<BranchResponse> {
    const branch = await this.prisma.branch.findFirst({
      where: { id, archivedAt: null },
      select: {
        ...branchCardSelect,
        address: true,
        mapUrl: true,
        phone: true,
        restaurant: {
          select: {
            id: true,
            name: true,
            cuisine: { select: { slug: true, name: true } },
            _count: { select: { branches: { where: { archivedAt: null } } } },
          },
        },
        openingHours: openingHoursSelect,
      },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    const clock = beirutClock(now);
    const { restaurant, openingHours, ...rest } = branch;
    const card = toBranchCard(
      { ...rest, restaurant },
      openUntil(openingHours, clock),
    );
    return {
      ...card,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        branchCount: restaurant._count.branches,
      },
      address: branch.address,
      mapUrl: branch.mapUrl,
      phone: branch.phone,
      openingHours,
      today: clock.dayOfWeek,
    };
  }

  // The branch page's reviews: visible ones only (the VisibleReview view),
  // with the restaurant's reply
  async listReviews(
    branchId: string,
    query: BranchReviewListQuery,
  ): Promise<BranchReviewListResponse> {
    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, archivedAt: null },
      select: { id: true },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    const pageSize = BRANCH_REVIEW_PAGE_SIZE;
    const [rows, counts] = await Promise.all([
      this.prisma.$queryRaw<ReviewRow[]>`
        SELECT v.id, v.rating, v.body, v."authorName", v."createdAt", v."editedAt",
          u.name AS "userName",
          rr.body AS "replyBody", rr."createdAt" AS "replyCreatedAt"
        FROM "VisibleReview" v
        LEFT JOIN "User" u ON u.id = v."userId"
        LEFT JOIN "ReviewReply" rr ON rr."reviewId" = v.id
        WHERE v."branchId" = ${branchId}
        ORDER BY ${REVIEW_ORDER[query.sort]}, v.id
        LIMIT ${pageSize} OFFSET ${(query.page - 1) * pageSize}`,
      this.prisma.$queryRaw<{ rating: number; count: number }[]>`
        SELECT rating, count(*)::int AS count
        FROM "VisibleReview"
        WHERE "branchId" = ${branchId}
        GROUP BY rating`,
    ]);

    const countOf = new Map(counts.map((row) => [row.rating, row.count]));
    const distribution = [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: countOf.get(rating) ?? 0,
    }));

    return {
      items: rows.map((row) => ({
        id: row.id,
        authorName: reviewAuthorName(row.userName, row.authorName),
        rating: row.rating,
        body: row.body,
        createdAt: row.createdAt,
        editedAt: row.editedAt,
        reply:
          row.replyBody !== null && row.replyCreatedAt !== null
            ? { body: row.replyBody, createdAt: row.replyCreatedAt }
            : null,
      })),
      total: distribution.reduce((sum, row) => sum + row.count, 0),
      page: query.page,
      pageSize,
      distribution,
    };
  }

  // Loads the cards for the matching IDs, keeping the SQL query's order
  private async loadCards(rows: BranchSearchRow[]): Promise<BranchCard[]> {
    if (!rows.length) {
      return [];
    }
    const branches = await this.prisma.branch.findMany({
      where: { id: { in: rows.map((row) => row.id) } },
      select: branchCardSelect,
    });
    const byId = new Map(branches.map((branch) => [branch.id, branch]));

    return rows.flatMap((row) => {
      const branch = byId.get(row.id);
      // Missing if deleted between the two queries
      return branch ? [toBranchCard(branch, row.openUntil)] : [];
    });
  }
}
