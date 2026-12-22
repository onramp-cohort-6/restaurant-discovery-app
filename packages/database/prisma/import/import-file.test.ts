import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ImportFileError, parseImportFile } from './import-file';

const review = (over: Record<string, unknown> = {}) => ({
  externalId: 'b1:r1',
  authorName: 'Maya M.',
  rating: 4,
  foodRating: 5,
  serviceRating: null,
  valueRating: 4,
  quietRating: null,
  body: 'Great mezze.',
  daysAgo: 10,
  ...over,
});

const branch = (over: Record<string, unknown> = {}) => ({
  externalId: 'b1',
  name: 'Test Branch',
  area: 'hamra',
  mapUrl: 'https://maps.example/b1',
  phone: null,
  avgPricePerPerson: 25,
  tags: ['cozy'],
  openingHours: [{ dayOfWeek: 0, opensAt: 720, closesAt: 1500 }],
  reviews: [review()],
  ...over,
});

const file = (
  branches: unknown[] = [branch()],
  over: Record<string, unknown> = {},
) => ({
  format: 1,
  externalSource: 'test-source',
  restaurants: [
    {
      externalId: 'r1',
      name: 'Test',
      description: null,
      cuisine: 'lebanese',
      branches,
    },
  ],
  ...over,
});

const rejects = (json: unknown, message: RegExp) =>
  assert.throws(
    () => parseImportFile(json),
    (e) => e instanceof ImportFileError && message.test(e.message),
  );

describe('parseImportFile', () => {
  it('accepts a valid file and keeps every field', () => {
    const parsed = parseImportFile(file());
    assert.equal(parsed.externalSource, 'test-source');
    assert.deepEqual(parsed.restaurants[0]?.branches[0], branch());
  });

  it('refuses another format version', () => {
    rejects(file(undefined, { format: 2 }), /file\.format/);
  });

  it('names the field that is wrong', () => {
    rejects(
      file([branch({ reviews: [review({ rating: 6 })] })]),
      /branches\[0\]\.reviews\[0\]\.rating/,
    );
  });

  it('refuses a review body over 2,000 characters', () => {
    rejects(
      file([branch({ reviews: [review({ body: 'x'.repeat(2001) })] })]),
      /body/,
    );
  });

  it('refuses a null byte, which Postgres text cannot hold', () => {
    rejects(file([branch({ name: 'Bad\0name' })]), /null byte/);
  });

  it('refuses hours that close before they open or run past a day', () => {
    rejects(
      file([
        branch({
          openingHours: [{ dayOfWeek: 1, opensAt: 720, closesAt: 600 }],
        }),
      ]),
      /closesAt/,
    );
    rejects(
      file([
        branch({
          openingHours: [{ dayOfWeek: 1, opensAt: 720, closesAt: 2200 }],
        }),
      ]),
      /closesAt/,
    );
  });

  it('refuses a price that is not a whole number', () => {
    rejects(file([branch({ avgPricePerPerson: 12.5 })]), /avgPricePerPerson/);
  });

  it('refuses an externalId that appears twice', () => {
    rejects(file([branch(), branch()]), /externalId b1 appears twice/);
  });
});
