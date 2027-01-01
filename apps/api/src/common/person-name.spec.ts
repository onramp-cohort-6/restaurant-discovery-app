import { fullName, nameContains } from './person-name';

describe('fullName', () => {
  it('joins the first and last name', () => {
    expect(fullName({ firstName: 'Marie Claire', lastName: 'Haddad' })).toBe(
      'Marie Claire Haddad',
    );
  });

  it('is the first name alone when there is no last name', () => {
    expect(fullName({ firstName: 'Maya', lastName: '' })).toBe('Maya');
  });
});

describe('nameContains', () => {
  it('looks for each word in either name, literally', () => {
    const word = (contains: string) => {
      const text = { contains, mode: 'insensitive' };
      return { OR: [{ firstName: text }, { lastName: text }] };
    };
    expect(nameContains(' maya  50% ')).toEqual({
      AND: [word('maya'), word('50\\%')],
    });
  });
});
