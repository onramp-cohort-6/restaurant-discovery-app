import { reviewAuthorName } from './review-author';

describe('reviewAuthorName', () => {
  const diner = (firstName: string | null, lastName: string | null) =>
    reviewAuthorName({
      source: 'DINER',
      authorName: null,
      firstName,
      lastName,
    });

  it('shortens a diner to first name and initial', () => {
    expect(diner('Maya', 'Member')).toBe('Maya M.');
    expect(diner('Marie Claire', 'Haddad')).toBe('Marie Claire H.');
    expect(diner('Layla', 'el Khoury')).toBe('Layla E.');
  });

  it('keeps a character outside the basic Unicode range whole', () => {
    expect(diner('Marie Claire', '𠮷田')).toBe('Marie Claire 𠮷.');
  });

  it('shows the first name alone when there is no last name', () => {
    expect(diner('Maya', '')).toBe('Maya');
  });

  it('is null once the account is deleted', () => {
    expect(diner(null, null)).toBeNull();
  });

  it("shows an imported review's listed name", () => {
    expect(
      reviewAuthorName({
        source: 'IMPORT',
        authorName: 'Karl M.',
        firstName: null,
        lastName: null,
      }),
    ).toBe('Karl M.');
  });
});
