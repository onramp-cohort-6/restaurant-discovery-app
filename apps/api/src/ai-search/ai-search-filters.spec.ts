import type { AiSearchFilters } from '@repo/contracts';
import { zodTextFormat } from 'openai/helpers/zod';
import {
  llmFiltersSchema,
  relaxations,
  toBranchQuery,
  toFilters,
  withoutOther,
  type LlmFilters,
} from './ai-search-filters';

const nothing: LlmFilters = {
  cuisines: [],
  areas: [],
  city: null,
  tags: [],
  maxPrice: null,
  openNow: false,
};
const catalogue = {
  cuisines: [{ slug: 'italian', name: 'Italian' }],
  cities: [{ name: 'Beirut', areas: [{ slug: 'hamra', name: 'Hamra' }] }],
  tags: [{ slug: 'quiet', name: 'Quiet' }],
};
const schema = llmFiltersSchema(catalogue);

describe('llmFiltersSchema', () => {
  it('accepts filters from the catalogue', () => {
    const filters = {
      ...nothing,
      cuisines: ['italian'],
      areas: ['hamra'],
      city: 'Beirut',
      tags: ['quiet'],
      maxPrice: 30,
    };
    expect(schema.parse(filters)).toEqual(filters);
  });

  it.each([
    ['an unknown cuisine', { cuisines: ['martian'] }],
    ['an unknown area', { areas: ['atlantis'] }],
    ['an unknown city', { city: 'Paris' }],
    ['an unknown tag', { tags: ['haunted'] }],
    ['a price in words', { maxPrice: 'cheap' }],
  ])('rejects %s', (_name, change) => {
    expect(schema.safeParse({ ...nothing, ...change }).success).toBe(false);
  });

  it('converts to the strict JSON schema OpenAI needs', () => {
    expect(zodTextFormat(schema, 'search_filters')).toMatchObject({
      type: 'json_schema',
      strict: true,
      schema: {
        additionalProperties: false,
        required: Object.keys(nothing),
      },
    });
  });

  it.each([
    ['cuisines', { cuisines: ['italian'] }],
    ['cities', { areas: ['hamra'] }],
    ['cities', { city: 'Beirut' }],
    ['tags', { tags: ['quiet'] }],
  ])('works with no %s in the catalogue (%j)', (list, change) => {
    const empty = llmFiltersSchema({ ...catalogue, [list]: [] });
    expect(() => zodTextFormat(empty, 'search_filters')).not.toThrow();
    expect(empty.parse(nothing)).toEqual(nothing);
    expect(empty.safeParse({ ...nothing, ...change }).success).toBe(false);
  });
});

describe('withoutOther', () => {
  it('stops the AI from picking "Other"', () => {
    const cuisines = [...catalogue.cuisines, { slug: 'other', name: 'Other' }];
    const strict = llmFiltersSchema(withoutOther({ ...catalogue, cuisines }));
    expect(strict.safeParse({ ...nothing, cuisines: ['other'] }).success).toBe(
      false,
    );
    expect(
      strict.safeParse({ ...nothing, cuisines: ['italian'] }).success,
    ).toBe(true);
  });
});

describe('toFilters', () => {
  it('drops the city when areas are named, and repeated values', () => {
    expect(
      toFilters({
        ...nothing,
        areas: ['hamra', 'hamra'],
        city: 'Beirut',
      }),
    ).toMatchObject({ area: ['hamra'], city: null });
  });

  it.each([
    [30, 30],
    [29.9, 29],
    [0.8, 1],
    [0, null],
    [-5, null],
    [1e9, 10_000],
    [null, null],
  ])('reads a price of %s as %s', (maxPrice, expected) => {
    expect(toFilters({ ...nothing, maxPrice }).maxPrice).toBe(expected);
  });
});

describe('toBranchQuery', () => {
  it('matches any mood asked for, but every other tag', () => {
    const tags = ['cozy', 'free-parking', 'romantic', 'family-friendly'];
    expect(toBranchQuery(toFilters({ ...nothing, tags }))).toMatchObject({
      tag: ['cozy', 'romantic'],
      allTags: ['free-parking', 'family-friendly'],
    });
  });
});

describe('relaxations', () => {
  const filters: AiSearchFilters = {
    cuisine: ['italian'],
    area: ['hamra'],
    city: null,
    tag: ['quiet', 'wifi'],
    maxPrice: 30,
    openNow: true,
  };

  it('leaves out one filter at a time, the cuisine last', () => {
    expect(relaxations(filters)).toEqual([
      { relaxed: 'openNow', filters: { ...filters, openNow: false } },
      { relaxed: 'mood', filters: { ...filters, tag: ['wifi'] } },
      { relaxed: 'maxPrice', filters: { ...filters, maxPrice: null } },
      { relaxed: 'needs', filters: { ...filters, tag: ['quiet'] } },
      { relaxed: 'place', filters: { ...filters, area: [], city: null } },
      { relaxed: 'cuisine', filters: { ...filters, cuisine: [] } },
    ]);
  });

  it('skips filters that are not set', () => {
    expect(relaxations(toFilters(nothing))).toEqual([]);
  });
});
