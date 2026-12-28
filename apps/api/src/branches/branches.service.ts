import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  BRANCH_SEARCH_PAGE_SIZE,
  REVIEW_LIST_PAGE_SIZE,
  type BranchCard,
  type BranchDetailResponse,
  type BranchSearchQuery,
  type BranchSearchResponse,
  type ReviewListQuery,
  type ReviewListResponse,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { beirutClock } from './beirut-clock';
import {
  buildBranchSearchSql,
  KEYWORD_SIMILARITY_THRESHOLD,
  type AreaCountRow,
  type BranchSearchRow,
  type BranchFilters,
} from './branch-search.query';
import {
  reviewPageSql,
  starCountsSql,
  toReview,
  toStarCounts,
  type ReviewRow,
  type StarCountRow,
} from './branch-reviews.query';
import {
  branchScoresSql,
  toBranchScores,
  type BranchScoresRow,
} from './branch-scores.query';
import { openUntil } from './open-until';

const AREA_SELECT = { slug: true, name: true, city: true } as const;

@Injectable()
export class BranchesService {
  private readonly logger = new Logger(BranchesService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Public browse and filter. Branches are public tenant data: diners compare
  // every restaurant, so this query isn't scoped to one restaurantId.
  // `now` is a parameter so tests can fix the clock for "open now".
  async search(
    query: BranchSearchQuery,
    now: Date = new Date(),
  ): Promise<BranchSearchResponse> {
    const pageSize = BRANCH_SEARCH_PAGE_SIZE;
    const sql = buildBranchSearchSql(query, beirutClock(now), pageSize);

    const { total, rows, areas } = await this.prisma.$transaction(
      async (tx) => {
        if (query.q) {
          // Local to this transaction, so other queries keep Postgres's default
          await tx.$queryRaw`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(KEYWORD_SIMILARITY_THRESHOLD)}, true)`;
        }
        const [{ total }] = await tx.$queryRaw<[{ total: number }]>(sql.count);
        const rows = total
          ? await tx.$queryRaw<BranchSearchRow[]>(sql.page)
          : [];
        const areas = await tx.$queryRaw<AreaCountRow[]>(sql.areaCounts);
        return { total, rows, areas };
      },
    );

    const items = await this.loadCards(rows);
    this.logger.debug(
      `Search matched ${total} branches, returning ${items.length}`,
    );
    const areaCounts = Object.fromEntries(
      areas.map((area) => [area.slug, area.total]),
    );
    return { items, total, page: query.page, pageSize, areaCounts };
  }

  // Every branch the filters match, best rated first, for AI search to rank.
  // No keyword here: "q" needs search()'s similarity threshold.
  findMatches(
    query: Omit<BranchFilters, 'q'>,
    limit: number,
    now: Date = new Date(),
  ): Promise<BranchSearchRow[]> {
    const { page } = buildBranchSearchSql(
      { ...query, q: undefined },
      beirutClock(now),
      limit,
    );
    return this.prisma.$queryRaw<BranchSearchRow[]>(page);
  }

  // The public branch page. An archived branch is gone for diners, so it
  // answers 404 like an unknown ID. Public tenant data: not scoped to one
  // restaurantId. branchCount counts the restaurant's branches diners can see.
  async findOne(
    id: string,
    now: Date = new Date(),
  ): Promise<BranchDetailResponse> {
    const branch = await this.prisma.branch.findFirst({
      where: { id, archivedAt: null },
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        mapUrl: true,
        avgPricePerPerson: true,
        ratingAvg: true,
        ratingCount: true,
        restaurant: {
          select: {
            id: true,
            name: true,
            claimedAt: true,
            cuisine: { select: { slug: true, name: true } },
            _count: { select: { branches: { where: { archivedAt: null } } } },
          },
        },
        area: { select: AREA_SELECT },
        tags: {
          where: { active: true },
          select: { tag: { select: { slug: true, name: true } } },
          orderBy: { tag: { name: 'asc' } },
        },
        openingHours: {
          select: { dayOfWeek: true, opensAt: true, closesAt: true },
          orderBy: [{ dayOfWeek: 'asc' }, { opensAt: 'asc' }],
        },
      },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    const [scores] = await this.prisma.$queryRaw<[BranchScoresRow]>(
      branchScoresSql(id),
    );

    const { restaurant, tags, openingHours, ...details } = branch;
    return {
      ...details,
      scores: toBranchScores(scores),
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        claimed: restaurant.claimedAt !== null,
        branchCount: restaurant._count.branches,
      },
      cuisine: restaurant.cuisine,
      tags: tags.map(({ tag }) => tag),
      openingHours,
      openUntil: openUntil(openingHours, beirutClock(now)),
    };
  }

  // A page of the branch's reviews, with the star counts for the whole
  // branch. Reviews and replies are public tenant data, so no restaurantId
  // scope.
  async listReviews(
    id: string,
    query: ReviewListQuery,
  ): Promise<ReviewListResponse> {
    const branch = await this.prisma.branch.findFirst({
      where: { id, archivedAt: null },
      select: { id: true },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    const pageSize = REVIEW_LIST_PAGE_SIZE;
    const { starCounts, rows } = await this.prisma.$transaction(async (tx) => {
      const starCounts = toStarCounts(
        await tx.$queryRaw<StarCountRow[]>(starCountsSql(id)),
      );
      const total = starCounts.reduce((sum, count) => sum + count, 0);
      const rows = total
        ? await tx.$queryRaw<ReviewRow[]>(
            reviewPageSql(id, query.sort, query.page, pageSize),
          )
        : [];
      return { starCounts, rows };
    });

    return {
      items: rows.map(toReview),
      total: starCounts.reduce((sum, count) => sum + count, 0),
      starCounts,
      page: query.page,
      pageSize,
    };
  }

  // Loads the cards for the matching IDs, keeping the SQL query's order
  async loadCards(rows: BranchSearchRow[]): Promise<BranchCard[]> {
    if (!rows.length) {
      return [];
    }
    const branches = await this.prisma.branch.findMany({
      // Archived again: a branch archived since the SQL query ran stays out
      where: { id: { in: rows.map((row) => row.id) }, archivedAt: null },
      select: {
        id: true,
        name: true,
        avgPricePerPerson: true,
        ratingAvg: true,
        ratingCount: true,
        restaurant: {
          select: {
            id: true,
            name: true,
            cuisine: { select: { slug: true, name: true } },
          },
        },
        area: { select: AREA_SELECT },
        tags: {
          where: { active: true },
          select: { tag: { select: { slug: true, name: true } } },
          orderBy: { tag: { name: 'asc' } },
        },
        _count: { select: { openingHours: true } },
      },
    });
    const byId = new Map(branches.map((branch) => [branch.id, branch]));

    return rows.flatMap((row) => {
      const branch = byId.get(row.id);
      if (!branch) {
        return []; // Deleted between the two queries
      }
      const { restaurant } = branch;
      return [
        {
          id: branch.id,
          name: branch.name,
          restaurant: { id: restaurant.id, name: restaurant.name },
          cuisine: restaurant.cuisine,
          area: branch.area,
          avgPricePerPerson: branch.avgPricePerPerson,
          ratingAvg: branch.ratingAvg,
          ratingCount: branch.ratingCount,
          tags: branch.tags.map(({ tag }) => tag),
          openUntil: row.openUntil,
          hasHours: branch._count.openingHours > 0,
        },
      ];
    });
  }
}
