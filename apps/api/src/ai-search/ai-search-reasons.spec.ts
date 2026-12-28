import type { AiSearchFilters, BranchCard } from '@repo/contracts';
import { zodTextFormat } from 'openai/helpers/zod';
import { llmReasonsSchema, reasonsInput, toReasons } from './ai-search-reasons';

const card = (id: string, change: Partial<BranchCard> = {}) =>
  ({
    id,
    ratingAvg: 4.5,
    ratingCount: 12,
    hasHours: true,
    openUntil: 1410,
    ...change,
  }) as BranchCard;

const filters: AiSearchFilters = {
  cuisine: ['italian'],
  area: [],
  city: null,
  tag: [],
  maxPrice: null,
  openNow: false,
};

describe('reasonsInput', () => {
  it('numbers the places and leaves out unknown facts', () => {
    const input = reasonsInput(
      'cheaper',
      filters,
      [
        card('a'),
        card('b', { ratingAvg: null, hasHours: false, openUntil: null }),
        card('c', { ratingAvg: null, openUntil: null }),
      ],
      new Map([
        ['a', 'Page A'],
        ['b', 'Page B'],
      ]),
    );
    expect(JSON.parse(input)).toEqual({
      request: 'cheaper',
      filters,
      places: [
        {
          place: 1,
          facts:
            'Page A\nRated 4.5 out of 5 from 12 reviews\nOpen now, until 23:30',
        },
        { place: 2, facts: 'Page B' },
        { place: 3, facts: 'Closed now' },
      ],
    });
  });
});

describe('toReasons', () => {
  it('drops blank, overlong, missing and unknown ones', () => {
    const reasons = [
      { place: 1, reason: '  ' },
      { place: 2, reason: 'x'.repeat(221) },
      { place: 4, reason: 'Quiet.' },
      { place: 9, reason: 'Not on the list.' },
    ];
    expect(toReasons({ reasons }, 4)).toEqual([null, null, null, 'Quiet.']);
  });

  it('converts to the strict JSON schema OpenAI needs', () => {
    expect(() => zodTextFormat(llmReasonsSchema, 'reasons')).not.toThrow();
  });
});
