import {
  branchSearchQuerySchema,
  type BranchSearchQueryInput,
} from '@repo/contracts';
import {
  buildBranchSearchSql,
  effectiveSort,
  escapeLike,
} from './branch-search.query';

const MONDAY_1300 = { dayOfWeek: 1, minute: 13 * 60 };

const build = (input: BranchSearchQueryInput, clock = MONDAY_1300) =>
  buildBranchSearchSql(branchSearchQuerySchema.parse(input), clock, 20);

// Collapses whitespace so assertions don't depend on the SQL's layout
const text = (sql: { sql: string }) => sql.sql.replace(/\s+/g, ' ');

describe('buildBranchSearchSql', () => {
  it('always leaves out archived branches', () => {
    expect(text(build({}).count)).toContain('b."archivedAt" IS NULL');
  });

  it('adds only the filters that are set', () => {
    const sql = text(build({}).count);
    expect(sql).not.toContain('c.slug');
    expect(sql).not.toContain('"BranchTag"');
    expect(sql).not.toContain('ILIKE');
    expect(sql).not.toContain('open_now."closesAt" IS NOT NULL');
  });

  it('matches any of the picked tags, counting only active ones', () => {
    const { count } = build({ tag: ['quiet', 'cozy'] });
    expect(text(count)).toContain('EXISTS ( SELECT 1 FROM "BranchTag" bt');
    expect(text(count)).toContain('bt.active');
    expect(count.values).toContainEqual(['quiet', 'cozy']);
  });

  it('matches only branches with every one of allTags', () => {
    const query = branchSearchQuerySchema.parse({});
    const { count } = buildBranchSearchSql(
      { ...query, allTags: ['wifi', 'free-parking', 'wifi'] },
      MONDAY_1300,
      20,
    );
    expect(text(count)).toContain('count(DISTINCT t.slug)');
    expect(text(count)).toContain('bt.active');
    expect(count.values).toContainEqual(['wifi', 'free-parking']);
    expect(count.values).toContain(2);
  });

  it('checks yesterday for hours past midnight, wrapping Sunday to Saturday', () => {
    const { count } = build({ openNow: 'true' }, { dayOfWeek: 0, minute: 60 });
    expect(text(count)).toContain('open_now."closesAt" IS NOT NULL');
    // today, today, minute, minute, yesterday, minute + 1440
    expect(count.values.slice(0, 6)).toEqual([0, 0, 60, 60, 6, 1500]);
  });

  it('searches the keyword as a literal substring and a close word', () => {
    const { count } = build({ q: '50%_off' });
    expect(text(count)).toContain('ILIKE');
    expect(text(count)).toContain('<%');
    expect(text(count)).toContain('a.city ILIKE');
    expect(count.values).toContain('%50\\%\\_off%');
    expect(count.values).toContain('50%_off');
  });

  it('counts areas with every filter except area and city', () => {
    const { count, areaCounts } = build({
      cuisine: 'italian',
      area: 'hamra',
      city: 'Beirut',
    });
    expect(count.values).toContainEqual(['hamra']);
    expect(count.values).toContain('Beirut');
    expect(areaCounts.values).toContainEqual(['italian']);
    expect(areaCounts.values).not.toContainEqual(['hamra']);
    expect(areaCounts.values).not.toContain('Beirut');
    expect(text(areaCounts)).toContain('GROUP BY a.slug');
  });

  it('pages with LIMIT and OFFSET', () => {
    const { page } = build({ page: '3' });
    expect(page.values.slice(-2)).toEqual([20, 40]);
  });
});

describe('effectiveSort', () => {
  const sortOf = (input: BranchSearchQueryInput) =>
    effectiveSort(branchSearchQuerySchema.parse(input));

  it('defaults to rating, or relevance with a keyword', () => {
    expect(sortOf({})).toBe('rating');
    expect(sortOf({ q: 'pizza' })).toBe('relevance');
  });

  it('falls back to rating when relevance has no keyword', () => {
    expect(sortOf({ sort: 'relevance' })).toBe('rating');
  });

  it('keeps an explicit sort', () => {
    expect(sortOf({ q: 'pizza', sort: 'price' })).toBe('price');
  });
});

describe('escapeLike', () => {
  it('escapes LIKE wildcards and the escape character', () => {
    expect(escapeLike('a%b_c\\d')).toBe('a\\%b\\_c\\\\d');
  });
});

describe('branchSearchQuerySchema', () => {
  // Postgres rejects a null byte in text, which would answer 500
  it('rejects a null byte in the keyword or city', () => {
    expect(branchSearchQuerySchema.safeParse({ q: 'a\0b' }).success).toBe(
      false,
    );
    expect(branchSearchQuerySchema.safeParse({ city: '\0' }).success).toBe(
      false,
    );
    expect(branchSearchQuerySchema.safeParse({ q: 'pizza' }).success).toBe(
      true,
    );
  });
});
