import { PrismaService } from '../database/prisma.service';
import { toVectorLiteral } from './vector-literal';
import {
  VectorSearchService,
  type VectorSearchScope,
} from './vector-search.service';

describe('VectorSearchService', () => {
  const prisma = {
    actingAs: jest.fn(),
    $transaction: jest.fn(),
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
  };
  const service = new VectorSearchService(prisma as unknown as PrismaService);
  const vector = Array<number>(1536).fill(0.5);
  const sqlOf = () => {
    const [[select]] = prisma.$queryRaw.mock.calls as [
      [{ sql: string; values: unknown[] }],
    ];
    return select;
  };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.actingAs.mockReturnValue(prisma);
    prisma.$transaction.mockImplementation(
      (run: (tx: typeof prisma) => unknown) => run(prisma),
    );
    prisma.$queryRaw.mockResolvedValue([{ id: 'x', distance: '0.25' }]);
  });

  it.each([
    ['no scope', undefined],
    ['an unknown scope', { kind: 'everything' }],
    ['a restaurant scope without an ID', { kind: 'restaurant' }],
    [
      'a restaurant scope with an empty ID',
      { kind: 'restaurant', restaurantId: '' },
    ],
  ])('refuses %s', async (_name, scope) => {
    await expect(
      service.search(scope as unknown as VectorSearchScope, vector, {
        limit: 5,
      }),
    ).rejects.toThrow('needs a scope');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([0, 101, 2.5])('refuses a limit of %s', async (limit) => {
    await expect(
      service.search({ kind: 'public' }, vector, { limit }),
    ).rejects.toThrow('limit');
  });

  it('refuses a vector of the wrong size', async () => {
    await expect(
      service.search({ kind: 'public' }, [1, 2, 3], { limit: 5 }),
    ).rejects.toThrow('1536');
  });

  it('answers an empty candidate list without a query', async () => {
    await expect(
      service.search({ kind: 'public' }, vector, { limit: 5, ids: [] }),
    ).resolves.toEqual([]);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('searches branch vectors of the current model, skipping archived branches', async () => {
    await expect(
      service.search({ kind: 'public' }, vector, { limit: 5 }),
    ).resolves.toEqual([{ id: 'x', distance: 0.25 }]);

    const { sql } = sqlOf();
    expect(sql).toContain('FROM "BranchEmbedding" e');
    expect(sql).toContain('b."archivedAt" IS NULL');
    // A constant, not a parameter, so Postgres can use the partial index
    expect(sql).toContain(`e."model" = 'text-embedding-3-small'`);
    expect(sql).not.toContain('"restaurantId" =');
    expect(prisma.actingAs).not.toHaveBeenCalled();
  });

  it('keeps a restaurant search to that restaurant and to visible reviews', async () => {
    await service.search(
      { kind: 'restaurant', restaurantId: 'restaurant-1' },
      vector,
      { limit: 5, ids: ['review-1'] },
    );

    expect(prisma.actingAs).toHaveBeenCalledWith({
      restaurantId: 'restaurant-1',
    });
    const { sql, values } = sqlOf();
    expect(sql).toContain('FROM "ReviewEmbedding" e');
    expect(sql).toContain('JOIN "VisibleReview" r');
    expect(sql).toContain('e."restaurantId" =');
    expect(sql).toContain('e."reviewId" = ANY(');
    expect(values).toEqual(
      expect.arrayContaining(['restaurant-1', ['review-1']]),
    );
  });
});

describe('toVectorLiteral', () => {
  it('writes pgvector text', () => {
    expect(toVectorLiteral([1, -0.5, 2e-7])).toBe('[1,-0.5,2e-7]');
  });

  it('refuses NaN and infinity', () => {
    expect(() => toVectorLiteral([1, Number.NaN])).toThrow();
    expect(() => toVectorLiteral([Number.POSITIVE_INFINITY])).toThrow();
  });
});
