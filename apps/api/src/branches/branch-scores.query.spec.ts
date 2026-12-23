import {
  branchScoresSql,
  MIN_RATINGS_PER_SCORE,
  toBranchScores,
  type BranchScoresRow,
} from './branch-scores.query';

describe('branch scores', () => {
  const row: BranchScoresRow = {
    foodAverage: 4.8,
    foodCount: 5,
    serviceAverage: 4.5,
    serviceCount: 4,
    valueAverage: 4.6,
    valueCount: 12,
    quietAverage: null,
    quietCount: 0,
  };

  it('shows a score from 5 ratings, with its count, and hides the others', () => {
    expect(MIN_RATINGS_PER_SCORE).toBe(5);
    expect(toBranchScores(row)).toEqual({
      food: { average: 4.8, count: 5 },
      service: null, // 4 ratings
      value: { average: 4.6, count: 12 },
      quiet: null, // Never rated
    });
  });

  it('reads visible reviews only', () => {
    const sql = branchScoresSql('b1');
    expect(sql.strings.join('?')).toContain('FROM "VisibleReview"');
    expect(sql.strings.join('?')).not.toMatch(/FROM "Review"/);
    expect(sql.values).toEqual(['b1']);
  });
});
