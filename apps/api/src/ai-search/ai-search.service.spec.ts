import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AiService } from '../ai/ai.service';
import { BranchesService } from '../branches/branches.service';
import { CatalogueService } from '../catalogue/catalogue.service';
import { VectorSearchService } from '../embeddings/vector-search.service';
import { AiSearchQuotaService } from './ai-search-quota.service';
import { AiSearchService } from './ai-search.service';

describe('AiSearchService', () => {
  const ai = { isEnabled: true, extract: jest.fn(), embed: jest.fn() };
  const quota = { use: jest.fn(), giveBack: jest.fn() };
  const branches = { findMatches: jest.fn(), loadCards: jest.fn() };
  const vectors = { search: jest.fn() };
  const diner = { id: 'diner', role: 'MEMBER' as const };
  const rows = (...ids: string[]) => ids.map((id) => ({ id, openUntil: null }));
  let service: AiSearchService;

  beforeEach(async () => {
    jest.resetAllMocks();
    ai.isEnabled = true;
    ai.embed.mockResolvedValue([[1]]);
    ai.extract.mockResolvedValue({
      cuisines: ['italian'],
      areas: [],
      city: null,
      tags: ['quiet'],
      maxPrice: 30,
      openNow: false,
    });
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

    const result = await service.search(diner, 'quiet Italian');
    expect(result.items).toEqual(rows('g', 'c', 'a', 'b', 'd'));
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

    const result = await service.search(diner, 'quiet Italian under $30');
    expect(result.relaxed).toBe('maxPrice');
    expect(result.filters.maxPrice).toBe(30);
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
    await expect(service.search(diner, 'quiet')).resolves.toMatchObject({
      items: [],
      relaxed: null,
    });
  });

  it('does not count admins', async () => {
    branches.findMatches.mockResolvedValue(rows('a'));
    const result = await service.search(
      { id: 'admin', role: 'SUPER_ADMIN' },
      'quiet',
    );
    expect(result.remainingToday).toBeNull();
    expect(quota.use).not.toHaveBeenCalled();
  });

  it('gives the search back when the AI fails', async () => {
    ai.extract.mockRejectedValue(new ServiceUnavailableException());
    await expect(service.search(diner, 'quiet')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(quota.giveBack).toHaveBeenCalledWith('today');
  });

  it('does not call the AI once the quota is used up', async () => {
    quota.use.mockRejectedValue(new Error('429'));
    await expect(service.search(diner, 'quiet')).rejects.toThrow('429');
    expect(ai.extract).not.toHaveBeenCalled();
    expect(quota.giveBack).not.toHaveBeenCalled();
  });

  it('answers 503 without counting when AI is turned off', async () => {
    ai.isEnabled = false;
    await expect(service.search(diner, 'quiet')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(quota.use).not.toHaveBeenCalled();
  });
});
