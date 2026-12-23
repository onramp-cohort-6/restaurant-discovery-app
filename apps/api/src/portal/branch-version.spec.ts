import { branchVersion, type VersionedBranch } from './branch-version';

describe('branchVersion', () => {
  const branch: VersionedBranch = {
    name: 'Hamra',
    address: null,
    phone: '01 234 567',
    mapUrl: null,
    avgPricePerPerson: 20,
    area: { slug: 'hamra' },
    openingHours: [
      { dayOfWeek: 1, opensAt: 720, closesAt: 1380 },
      { dayOfWeek: 2, opensAt: 720, closesAt: 1380 },
    ],
    tags: [{ tag: { slug: 'quiet' } }, { tag: { slug: 'wifi' } }],
  };
  const version = branchVersion(branch);

  it('is the same for the same branch, whatever order rows come in', () => {
    expect(
      branchVersion({
        ...branch,
        openingHours: [...branch.openingHours].reverse(),
        tags: [...branch.tags].reverse(),
      }),
    ).toBe(version);
  });

  it.each<[string, Partial<VersionedBranch>]>([
    ['the name', { name: 'Hamra 2' }],
    ['the area', { area: { slug: 'badaro' } }],
    ['the phone', { phone: null }],
    ['the price', { avgPricePerPerson: 21 }],
    ['the hours', { openingHours: branch.openingHours.slice(1) }],
    ['the tags', { tags: [{ tag: { slug: 'quiet' } }] }],
  ])('changes with %s', (_, change) => {
    expect(branchVersion({ ...branch, ...change })).not.toBe(version);
  });

  it('tells an empty field from the text "null"', () => {
    expect(branchVersion({ ...branch, address: 'null' })).not.toBe(version);
  });
});
