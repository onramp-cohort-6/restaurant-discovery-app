import { reviewAuthorName } from './review-author';

describe('reviewAuthorName', () => {
  const diner = (userName: string | null) =>
    reviewAuthorName({ source: 'DINER', authorName: null, userName });

  it('shortens a diner to first name and initial', () => {
    expect(diner('Maya Member')).toBe('Maya M.');
    expect(diner('  layla  el  khoury ')).toBe('layla E.');
  });

  it('keeps a single name as it is', () => {
    expect(diner('Maya')).toBe('Maya');
  });

  it('is null once the account is deleted', () => {
    expect(diner(null)).toBeNull();
    expect(diner('   ')).toBeNull();
  });

  it("shows an imported review's listed name", () => {
    expect(
      reviewAuthorName({
        source: 'IMPORT',
        authorName: 'Karl M.',
        userName: null,
      }),
    ).toBe('Karl M.');
  });
});
