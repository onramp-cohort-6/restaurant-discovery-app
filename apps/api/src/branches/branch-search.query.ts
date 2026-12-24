import { Prisma } from '@repo/db';
import type { BranchSearchQuery, BranchSearchSort } from '@repo/contracts';
import type { BeirutClock } from './beirut-clock';

// How close a keyword must be to a name or description to match despite a
// typo (pg_trgm word_similarity, 0-1). Postgres's default of 0.6 misses
// "trattria" (0.58) and "sakra" (0.5); 0.45 catches them with no false
// matches on the seed. Set per transaction so the trigram indexes still apply.
export const KEYWORD_SIMILARITY_THRESHOLD = 0.45;

// AI search also asks for tags a branch must all have; browse has no such filter
export type BranchFilters = BranchSearchQuery & { allTags?: string[] };

export interface BranchSearchRow {
  id: string;
  openUntil: number | null;
}

export interface AreaCountRow {
  slug: string;
  total: number;
}

export interface BranchSearchSql {
  count: Prisma.Sql;
  areaCounts: Prisma.Sql;
  page: Prisma.Sql;
}

export function effectiveSort(query: BranchSearchQuery): BranchSearchSort {
  if (!query.q) {
    return !query.sort || query.sort === 'relevance' ? 'rating' : query.sort;
  }
  return query.sort ?? 'relevance';
}

// LIKE treats % and _ as wildcards; a keyword like "50%" must match literally
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

// One query for every filter, so "open now" and keyword matching run in SQL.
// Returns only IDs (and today's closing time); the service loads the cards.
export function buildBranchSearchSql(
  query: BranchFilters,
  clock: BeirutClock,
  pageSize: number,
): BranchSearchSql {
  const { dayOfWeek: today, minute } = clock;
  const yesterday = (today + 6) % 7;

  const conditions: Prisma.Sql[] = [Prisma.sql`b."archivedAt" IS NULL`];

  if (query.cuisine?.length) {
    conditions.push(Prisma.sql`c.slug = ANY(${query.cuisine}::text[])`);
  }
  if (query.maxPrice !== undefined) {
    // A branch with no price never matches a price limit
    conditions.push(Prisma.sql`b."avgPricePerPerson" <= ${query.maxPrice}`);
  }
  if (query.tag?.length) {
    // Any of the picked tags, like cuisines and areas: each tick widens the
    // results. Only tags the owner hasn't removed count.
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "BranchTag" bt
      JOIN "Tag" t ON t.id = bt."tagId"
      WHERE bt."branchId" = b.id AND bt.active AND t.slug = ANY(${query.tag}::text[])
    )`);
  }
  if (query.allTags?.length) {
    const wanted = [...new Set(query.allTags)];
    conditions.push(Prisma.sql`(
      SELECT count(DISTINCT t.slug) FROM "BranchTag" bt
      JOIN "Tag" t ON t.id = bt."tagId"
      WHERE bt."branchId" = b.id AND bt.active AND t.slug = ANY(${wanted}::text[])
    ) = ${wanted.length}`);
  }
  if (query.openNow) {
    conditions.push(Prisma.sql`open_now."closesAt" IS NOT NULL`);
  }

  let relevance = Prisma.sql`0`;
  if (query.q) {
    const q = query.q;
    const pattern = `%${escapeLike(q)}%`;
    // ILIKE finds substrings ("sole" in "Trattoria Sole"); <% finds a close
    // word despite a typo ("trattria"). Both use the trigram indexes.
    conditions.push(Prisma.sql`(
      r.name ILIKE ${pattern} OR b.name ILIKE ${pattern}
      OR r.description ILIKE ${pattern}
      OR c.name ILIKE ${pattern} OR a.name ILIKE ${pattern}
      OR a.city ILIKE ${pattern}
      OR ${q}::text <% r.name OR ${q}::text <% b.name
      OR ${q}::text <% r.description
      OR ${q}::text <% c.name OR ${q}::text <% a.name
      OR ${q}::text <% a.city
    )`);
    relevance = Prisma.sql`GREATEST(
      word_similarity(${q}::text, b.name),
      word_similarity(${q}::text, r.name),
      word_similarity(${q}::text, c.name),
      word_similarity(${q}::text, a.name),
      word_similarity(${q}::text, a.city),
      0.8 * word_similarity(${q}::text, coalesce(r.description, ''))
    )`;
  }

  // Today's rows open now, plus yesterday's rows that run past midnight
  // (Saturday 18:00-02:00 is open on Sunday at 01:00). closesAt comes back on
  // today's scale: yesterday's 1560 (02:00) becomes 120.
  const from = Prisma.sql`
    FROM "Branch" b
    JOIN "Restaurant" r ON r.id = b."restaurantId"
    JOIN "Cuisine" c ON c.id = r."cuisineId"
    JOIN "Area" a ON a.id = b."areaId"
    LEFT JOIN LATERAL (
      SELECT max(
        CASE WHEN oh."dayOfWeek" = ${today} THEN oh."closesAt"
        ELSE oh."closesAt" - 1440 END
      ) AS "closesAt"
      FROM "OpeningHours" oh
      WHERE oh."branchId" = b.id
        AND (
          (oh."dayOfWeek" = ${today} AND oh."opensAt" <= ${minute} AND oh."closesAt" > ${minute})
          OR (oh."dayOfWeek" = ${yesterday} AND oh."closesAt" > ${minute + 1440})
        )
    ) open_now ON true`;

  // Kept apart from the other filters: the area counts leave them out, so the
  // menu shows what switching to another area would return
  const place: Prisma.Sql[] = [];
  if (query.area?.length) {
    place.push(Prisma.sql`a.slug = ANY(${query.area}::text[])`);
  }
  if (query.city) {
    place.push(Prisma.sql`a.city = ${query.city}`);
  }
  const fromWhere = Prisma.sql`${from} WHERE ${Prisma.join([...conditions, ...place], ' AND ')}`;

  const orderBy = {
    relevance: Prisma.sql`${relevance} DESC, b."ratingAvg" DESC NULLS LAST`,
    rating: Prisma.sql`b."ratingAvg" DESC NULLS LAST, b."ratingCount" DESC`,
    price: Prisma.sql`b."avgPricePerPerson" ASC NULLS LAST, b."ratingAvg" DESC NULLS LAST`,
    reviews: Prisma.sql`b."ratingCount" DESC, b."ratingAvg" DESC NULLS LAST`,
  }[effectiveSort(query)];

  return {
    count: Prisma.sql`SELECT count(*)::int AS total ${fromWhere}`,
    areaCounts: Prisma.sql`
      SELECT a.slug, count(*)::int AS total
      ${from} WHERE ${Prisma.join(conditions, ' AND ')}
      GROUP BY a.slug`,
    page: Prisma.sql`
      SELECT b.id, (open_now."closesAt" % 1440)::int AS "openUntil"
      ${fromWhere}
      ORDER BY ${orderBy}, b.name ASC, b.id ASC
      LIMIT ${pageSize} OFFSET ${(query.page - 1) * pageSize}`,
  };
}
