import { Injectable, Logger } from '@nestjs/common';
import {
  BRANCH_SEARCH_PAGE_SIZE,
  type BranchCard,
  type BranchSearchQuery,
  type BranchSearchResponse,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { beirutClock } from './beirut-clock';
import {
  buildBranchSearchSql,
  KEYWORD_SIMILARITY_THRESHOLD,
  type BranchSearchRow,
} from './branch-search.query';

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

  // Loads the cards for the matching IDs, keeping the SQL query's order
  private async loadCards(rows: BranchSearchRow[]): Promise<BranchCard[]> {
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
        area: { select: { slug: true, name: true, city: true } },
        tags: {
          where: { active: true },
          select: { tag: { select: { slug: true, name: true } } },
          orderBy: { tag: { name: 'asc' } },
        },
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
        },
      ];
    });
  }
}
