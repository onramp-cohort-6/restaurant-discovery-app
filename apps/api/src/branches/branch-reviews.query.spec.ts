import type { Prisma } from '@repo/db';
import {
  reviewPageSql,
  starCountsSql,
  toReview,
  toStarCounts,
  type ReviewRow,
} from './branch-reviews.query';

const sqlText = (sql: Prisma.Sql) => sql.strings.join('?');

describe('branch reviews query', () => {
  it('reads through VisibleReview only', () => {
    for (const sql of [
      starCountsSql('b1'),
      reviewPageSql('b1', 'recent', 1, 10),
    ]) {
      expect(sqlText(sql)).toContain('FROM "VisibleReview"');
      expect(sqlText(sql)).not.toMatch(/FROM "Review"/);
    }
  });

  it('counts the author’s visible reviews, not all of them', () => {
    expect(sqlText(reviewPageSql('b1', 'recent', 1, 10))).toMatch(
      /SELECT count\(\*\)::int FROM "VisibleReview" v WHERE v."userId" = r."userId"/,
    );
  });

  it.each([
    ['recent', /ORDER BY r."createdAt" DESC, r.id DESC/],
    ['highest', /ORDER BY r.rating DESC, r."createdAt" DESC/],
    ['lowest', /ORDER BY r.rating ASC, r."createdAt" DESC/],
  ] as const)('sorts %s', (sort, order) => {
    expect(sqlText(reviewPageSql('b1', sort, 1, 10))).toMatch(order);
  });

  it('pages with LIMIT and OFFSET', () => {
    const sql = reviewPageSql('b1', 'recent', 3, 10);
    expect(sql.values).toEqual(['b1', 10, 20]);
  });

  it('fills the star counts from 1 to 5 stars', () => {
    expect(
      toStarCounts([
        { rating: 4, count: 2 },
        { rating: 1, count: 5 },
      ]),
    ).toEqual([5, 0, 0, 2, 0]);
  });

  describe('toReview', () => {
    const row: ReviewRow = {
      id: 'rev1',
      source: 'IMPORT',
      authorName: 'Karl M.',
      firstName: null,
      lastName: null,
      authorReviewCount: null,
      rating: 4,
      body: 'Good',
      createdAt: new Date('2026-12-01'),
      replyBody: null,
      replyCreatedAt: null,
      replyAuthorName: null,
    };

    it('shows an imported review with its listed name', () => {
      expect(toReview(row)).toEqual({
        id: 'rev1',
        authorName: 'Karl M.',
        authorReviewCount: null,
        rating: 4,
        body: 'Good',
        createdAt: row.createdAt,
        reply: null,
      });
    });

    it('adds the reply with its author’s first name', () => {
      const replied = toReview({
        ...row,
        replyBody: 'Thank you!',
        replyCreatedAt: new Date('2026-12-02'),
        replyAuthorName: 'Rami',
      });
      expect(replied.reply).toEqual({
        body: 'Thank you!',
        createdAt: new Date('2026-12-02'),
        authorName: 'Rami',
      });
    });

    it('keeps a reply whose author was deleted', () => {
      const replied = toReview({
        ...row,
        replyBody: 'Thank you!',
        replyCreatedAt: new Date('2026-12-02'),
      });
      expect(replied.reply?.authorName).toBeNull();
    });
  });
});
