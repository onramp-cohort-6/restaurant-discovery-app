import { planTagChanges } from './tag-changes';

describe('planTagChanges', () => {
  const existing = [
    { id: 'row-wifi', tagId: 'wifi', active: true }, // imported, kept
    { id: 'row-loud', tagId: 'lively', active: true }, // AI, removed now
    { id: 'row-quiet', tagId: 'quiet', active: false }, // removed earlier
  ];

  it('turns off a removed tag instead of deleting it', () => {
    expect(planTagChanges(existing, ['wifi']).deactivate).toEqual(['row-loud']);
  });

  it('leaves an active tag alone, so it keeps its source', () => {
    const changes = planTagChanges(existing, ['wifi', 'lively']);
    expect(changes).toEqual({ deactivate: [], reactivate: [], create: [] });
  });

  it('turns a removed tag back on when the staff pick it again', () => {
    expect(planTagChanges(existing, ['quiet']).reactivate).toEqual([
      'row-quiet',
    ]);
  });

  it('creates rows only for tags the branch never had, once each', () => {
    expect(
      planTagChanges(existing, ['terrace', 'terrace', 'wifi']).create,
    ).toEqual(['terrace']);
  });

  it('turns every active tag off for an empty set', () => {
    expect(planTagChanges(existing, []).deactivate).toEqual([
      'row-wifi',
      'row-loud',
    ]);
  });
});
