import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AiSearchFilters } from '@repo/contracts';
import { AiService } from '../ai/ai.service';
import { BranchesService } from '../branches/branches.service';
import { CatalogueService } from '../catalogue/catalogue.service';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { VectorSearchService } from '../embeddings/vector-search.service';
import { AiSearchQuotaService } from './ai-search-quota.service';
import { AiSearchService } from './ai-search.service';

describe('AiSearchService', () => {
  const ai = { isEnabled: true, extract: jest.fn(), embed: jest.fn() };
  const quota = { use: jest.fn(), giveBack: jest.fn(), remaining: jest.fn() };
  const branches = { findMatches: jest.fn(), loadCards: jest.fn() };
  const embeddings = { branchDocuments: jest.fn() };
  const vectors = { search: jest.fn() };
  const diner = { id: 'diner', role: 'MEMBER' as const };
  const rows = (...ids: string[]) => ids.map((id) => ({ id, openUntil: null }));
  const found = {
    cuisines: ['italian'],
    areas: [] as string[],
    city: null,
    tags: ['quiet'],
    maxPrice: 30,
    openNow: false,
  };
  const current: AiSearchFilters = {
    cuisine: ['italian'],
    area: [],
    city: null,
    tag: ['quiet'],
    maxPrice: 30,
    openNow: false,
  };
  // One AI call reads the filters, another writes the reasons
  const answer = (filters: unknown, reasons: unknown) =>
    ai.extract.mockImplementation(({ name }: { name: string }) =>
      name === 'search_filters'
        ? Promise.resolve(filters)
        : reasons instanceof Error
          ? Promise.reject(reasons)
          : Promise.resolve(reasons),
    );
  let service: AiSearchService;

  beforeEach(async () => {
    jest.resetAllMocks();
    ai.isEnabled = true;
    ai.embed.mockResolvedValue([[1]]);
    answer(found, { reasons: [] });
    embeddings.branchDocuments.mockResolvedValue(new Map());
    quota.use.mockResolvedValue({ key: 'today', remaining: 29 });
    branches.loadCards.mockImplementation((found: unknown) =>
      Promise.resolve(found),
    );
    vectors.search.mockResolvedValue([]);
    const module = await Test.createTestingModule({
      providers: [
        AiSearchService,
        { provide: AiService, useValue: ai },
        { provide: AiSearchQuotaService, useValue: quota },
        {
          provide: CatalogueService,
          useValue: {
            getOptions: () =>
              Promise.resolve({ cuisines: [], cities: [], tags: [] }),
          },
        },
        { provide: BranchesService, useValue: branches },
        { provide: EmbeddingsService, useValue: embeddings },
        { provide: VectorSearchService, useValue: vectors },
      ],
    }).compile();
    service = module.get(AiSearchService);
  });

  it('ranks the matches by vector and fills up with the best rated', async () => {
    branches.findMatches.mockResolvedValue(
      rows('a', 'b', 'c', 'd', 'e', 'f', 'g'),
    );
    vectors.search.mockResolvedValue([
      { id: 'g', distance: 0.1 },
      { id: 'c', distance: 0.2 },
    ]);

    const result = await service.search(diner, { query: 'quiet Italian' });
    expect(result.items.map(({ id }) => id)).toEqual(['g', 'c', 'a', 'b', 'd']);
    expect(result).toMatchObject({ relaxed: null, remainingToday: 29 });
    expect(vectors.search).toHaveBeenCalledWith({ kind: 'public' }, [1], {
      limit: 5,
      ids: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    });
  });

  it('leaves out one filter when nothing matches, and says which', async () => {
    branches.findMatches
      .mockResolvedValueOnce([]) // every filter
      .mockResolvedValueOnce([]) // without the mood
      .mockResolvedValueOnce(rows('a')); // without the price

    const result = await service.search(diner, {
      query: 'quiet Italian under $30',
    });
    expect(result.relaxed).toBe('maxPrice');
    expect(result.filters.maxPrice).toBe(30);
    expect(result.applied).toEqual({ ...current, maxPrice: null });
    expect(branches.findMatches).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cuisine: ['italian'],
        tag: ['quiet'],
        maxPrice: undefined,
      }),
      expect.any(Number),
      expect.any(Date),
    );
  });

  it('answers with no results when leaving one filter out is not enough', async () => {
    branches.findMatches.mockResolvedValue([]);
    await expect(
      service.search(diner, { query: 'quiet' }),
    ).resolves.toMatchObject({
      items: [],
      relaxed: null,
    });
  });

  it('does not count admins', async () => {
    branches.findMatches.mockResolvedValue(rows('a'));
    const result = await service.search(
      { id: 'admin', role: 'SUPER_ADMIN' },
      { query: 'quiet' },
    );
    expect(result.remainingToday).toBeNull();
    expect(quota.use).not.toHaveBeenCalled();
  });

  it('gives the search back when the AI fails', async () => {
    ai.extract.mockRejectedValue(new ServiceUnavailableException());
    await expect(
      service.search(diner, { query: 'quiet' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(quota.giveBack).toHaveBeenCalledWith('today');
  });

  it('does not call the AI once the quota is used up', async () => {
    quota.use.mockRejectedValue(new Error('429'));
    await expect(service.search(diner, { query: 'quiet' })).rejects.toThrow(
      '429',
    );
    expect(ai.extract).not.toHaveBeenCalled();
    expect(quota.giveBack).not.toHaveBeenCalled();
  });

  it('answers 503 without counting when AI is turned off', async () => {
    ai.isEnabled = false;
    await expect(
      service.search(diner, { query: 'quiet' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(quota.use).not.toHaveBeenCalled();
  });

  it('adds one reason per result, matched by its number', async () => {
    branches.findMatches.mockResolvedValue(rows('a', 'b'));
    answer(found, {
      reasons: [
        { place: 2, reason: 'About $20 per person.' },
        { place: 1, reason: ' Quiet,\nin Hamra. ' },
      ],
    });
    const { items } = await service.search(diner, { query: 'quiet' });
    expect(items.map(({ reason }) => reason)).toEqual([
      'Quiet, in Hamra.',
      'About $20 per person.',
    ]);
  });

  it('still answers, and counts the search, when the reasons fail', async () => {
    branches.findMatches.mockResolvedValue(rows('a'));
    answer(found, new ServiceUnavailableException());
    const { items } = await service.search(diner, { query: 'quiet' });
    expect(items).toEqual([{ id: 'a', openUntil: null, reason: null }]);
    expect(quota.giveBack).not.toHaveBeenCalled();
  });

  it('does not ask for reasons when there are no results', async () => {
    branches.findMatches.mockResolvedValue([]);
    await service.search(diner, { query: 'quiet' });
    expect(ai.extract).toHaveBeenCalledTimes(1);
  });

  it('changes the current filters for a follow-up, and ranks by all of it', async () => {
    branches.findMatches.mockResolvedValue(rows('a'));
    answer({ ...found, maxPrice: 20 }, { reasons: [] });
    const result = await service.search(diner, {
      query: 'quiet Italian',
      earlier: ['with a sea view'],
      filters: current,
      refinement: 'make it cheaper',
      averagePrice: 28,
    });
    expect(result.filters).toEqual({ ...current, maxPrice: 20 });

    const [{ input }] = ai.extract.mock.calls[0] as [{ input: string }];
    expect(JSON.parse(input)).toEqual({
      search: ['quiet Italian', 'with a sea view'],
      filters: found,
      averagePrice: 28,
      change: 'make it cheaper',
    });
    expect(ai.embed).toHaveBeenCalledWith(
      ['quiet Italian. with a sea view. make it cheaper'],
      expect.anything(),
    );
    expect(quota.use).toHaveBeenCalledTimes(1);
  });

  it('uses filters the diner changed as they are, without the AI', async () => {
    branches.findMatches.mockResolvedValue([]);
    const filters = { ...current, tag: [] };
    const result = await service.search(diner, { query: 'quiet', filters });
    expect(result.filters).toEqual(filters);
    expect(ai.extract).not.toHaveBeenCalled();
    expect(quota.use).toHaveBeenCalledTimes(1);
  });

  it('writes the reasons for the changed filters, not the first sentence', async () => {
    branches.findMatches.mockResolvedValue(rows('a'));
    const filters = { ...current, maxPrice: null };
    await service.search(diner, { query: 'Italian under $30', filters });
    const [{ input }] = ai.extract.mock.calls[0] as [{ input: string }];
    expect(JSON.parse(input)).toMatchObject({ request: null, filters });
  });

  it('tells how many searches are left, with no limit for admins', async () => {
    quota.remaining.mockResolvedValue(12);
    await expect(service.quotaFor(diner)).resolves.toEqual({
      enabled: true,
      dailyLimit: 30,
      remainingToday: 12,
    });
    await expect(
      service.quotaFor({ id: 'admin', role: 'SUPER_ADMIN' }),
    ).resolves.toEqual({
      enabled: true,
      dailyLimit: null,
      remainingToday: null,
    });
  });
});
