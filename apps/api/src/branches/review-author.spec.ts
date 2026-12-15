import { reviewAuthorName } from './review-author';

describe('reviewAuthorName', () => {
  it("shows a diner's first name and last initial", () => {
    expect(reviewAuthorName('Rita Saab', null)).toBe('Rita S.');
    expect(reviewAuthorName('  Jad  El  khoury ', null)).toBe('Jad K.');
  });

  it('shows a one-word name as it is', () => {
    expect(reviewAuthorName('Maya', null)).toBe('Maya');
  });

  it('keeps the name of an imported review', () => {
    expect(reviewAuthorName(null, 'Lara S.')).toBe('Lara S.');
  });

  it('names a deleted account', () => {
    expect(reviewAuthorName(null, null)).toBe('Former member');
  });
});
