import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import {
  branchReviewListQuerySchema,
  branchSearchQuerySchema,
} from '@repo/contracts';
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
    $queryRaw: jest.fn(),
    branch: { findMany: jest.fn(), findFirst: jest.fn() },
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

  describe('findOne', () => {
    // Monday 13:00 in Beirut (UTC+2 in December)
    const MON_1300 = new Date('2026-12-14T11:00:00Z');

    it('answers 404 for a missing or archived branch', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);

      await expect(service.findOne('b1')).rejects.toThrow(NotFoundException);
      expect(prisma.branch.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'b1', archivedAt: null } }),
      );
    });

    it('adds the hours, open status, today and the branch count', async () => {
      const { restaurant, ...rest } = branch('b1');
      const openingHours = [
        { dayOfWeek: 1, opensAt: 720, closesAt: 930 },
        { dayOfWeek: 1, opensAt: 1140, closesAt: 1410 },
      ];
      prisma.branch.findFirst.mockResolvedValue({
        ...rest,
        address: 'Gouraud Street',
        mapUrl: null,
        phone: '+961 1 300 201',
        restaurant: { ...restaurant, _count: { branches: 2 } },
        openingHours,
      });

      const result = await service.findOne('b1', MON_1300);

      expect(result).toMatchObject({
        id: 'b1',
        restaurant: { id: 'r-b1', name: 'Trattoria Sole', branchCount: 2 },
        cuisine: { slug: 'italian' },
        address: 'Gouraud Street',
        phone: '+961 1 300 201',
        openingHours,
        openUntil: 930,
        today: 1,
      });
    });
  });

  describe('listReviews', () => {
    const query = branchReviewListQuerySchema.parse({});

    it('answers 404 for a missing branch without reading reviews', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);

      await expect(service.listReviews('b1', query)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('names authors, attaches replies and counts every rating', async () => {
      const createdAt = new Date('2026-12-01T10:00:00Z');
      prisma.branch.findFirst.mockResolvedValue({ id: 'b1' });
      prisma.$queryRaw
        .mockResolvedValueOnce([
          {
            id: 'v1',
            rating: 5,
            body: 'Great',
            authorName: null,
            userName: 'Rita Saab',
            createdAt,
            editedAt: null,
            replyBody: 'Thank you',
            replyCreatedAt: createdAt,
          },
          {
            id: 'v2',
            rating: 3,
            body: 'Fine',
            authorName: 'Lara S.',
            userName: null,
            createdAt,
            editedAt: null,
            replyBody: null,
            replyCreatedAt: null,
          },
        ])
        .mockResolvedValueOnce([
          { rating: 5, count: 1 },
          { rating: 3, count: 1 },
        ]);

      const result = await service.listReviews('b1', query);

      expect(result.items).toEqual([
        expect.objectContaining({
          authorName: 'Rita S.',
          reply: { body: 'Thank you', createdAt },
        }),
        expect.objectContaining({ authorName: 'Lara S.', reply: null }),
      ]);
      expect(result).toMatchObject({ total: 2, page: 1, pageSize: 10 });
      expect(result.distribution).toEqual([
        { rating: 5, count: 1 },
        { rating: 4, count: 0 },
        { rating: 3, count: 1 },
        { rating: 2, count: 0 },
        { rating: 1, count: 0 },
      ]);
    });
  });
});
