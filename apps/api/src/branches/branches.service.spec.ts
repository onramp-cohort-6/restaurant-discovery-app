import { Test, TestingModule } from '@nestjs/testing';
import { branchSearchQuerySchema } from '@repo/contracts';
import type { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { BranchesService } from './branches.service';

describe('BranchesService', () => {
  let service: BranchesService;
  const tx = {
    $queryRaw: jest.fn<Promise<unknown>, [TemplateStringsArray | Prisma.Sql]>(),
  };
  const prisma = {
    $transaction: jest.fn(),
    branch: { findMany: jest.fn() },
  };

  const branch = (id: string) => ({
    id,
    name: `Branch ${id}`,
    avgPricePerPerson: 25,
    ratingAvg: 4.5,
    ratingCount: 6,
    restaurant: {
      id: `r-${id}`,
      name: 'Trattoria Sole',
      cuisine: { slug: 'italian', name: 'Italian' },
    },
    area: { slug: 'gemmayzeh', name: 'Gemmayzeh', city: 'Beirut' },
    tags: [{ tag: { slug: 'quiet', name: 'Quiet' } }],
  });

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((run: (t: typeof tx) => unknown) =>
      run(tx),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BranchesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(BranchesService);
  });

  it('returns the cards in the order of the SQL query', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ total: 2 }]).mockResolvedValueOnce([
      { id: 'b2', openUntil: 930 },
      { id: 'b1', openUntil: null },
    ]);
    prisma.branch.findMany.mockResolvedValue([branch('b1'), branch('b2')]);

    const result = await service.search(branchSearchQuerySchema.parse({}));

    expect(result).toMatchObject({ total: 2, page: 1, pageSize: 20 });
    expect(result.items.map((item) => item.id)).toEqual(['b2', 'b1']);
    expect(result.items[0]).toMatchObject({
      openUntil: 930,
      restaurant: { id: 'r-b2', name: 'Trattoria Sole' },
      cuisine: { slug: 'italian' },
      tags: [{ slug: 'quiet', name: 'Quiet' }],
    });
    expect(result.items[1]).toMatchObject({ openUntil: null });
  });

  it('skips a branch archived after the SQL query ran', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ total: 1 }])
      .mockResolvedValueOnce([{ id: 'b1', openUntil: null }]);
    prisma.branch.findMany.mockResolvedValue([]);

    await service.search(branchSearchQuerySchema.parse({}));

    expect(prisma.branch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['b1'] }, archivedAt: null },
      }),
    );
  });

  it('sets the typo threshold only for a keyword search', async () => {
    tx.$queryRaw.mockResolvedValue([{ total: 0 }]);

    await service.search(branchSearchQuerySchema.parse({}));
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);

    tx.$queryRaw.mockClear();
    await service.search(branchSearchQuerySchema.parse({ q: 'pizza' }));
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    const [firstQuery] = tx.$queryRaw.mock.calls[0] ?? [];
    expect((firstQuery as TemplateStringsArray).join('')).toContain(
      'pg_trgm.word_similarity_threshold',
    );
  });

  it('skips the page query and the card lookup when nothing matches', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ total: 0 }]);

    const result = await service.search(branchSearchQuerySchema.parse({}));

    expect(result).toMatchObject({ total: 0, items: [] });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.branch.findMany).not.toHaveBeenCalled();
  });

  it('drops a branch deleted between the two queries', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ total: 2 }]).mockResolvedValueOnce([
      { id: 'b1', openUntil: null },
      { id: 'gone', openUntil: null },
    ]);
    prisma.branch.findMany.mockResolvedValue([branch('b1')]);

    const result = await service.search(branchSearchQuerySchema.parse({}));

    expect(result.items.map((item) => item.id)).toEqual(['b1']);
  });
});
