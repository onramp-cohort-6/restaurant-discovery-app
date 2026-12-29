import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  branchSearchQuerySchema,
  reviewListQuerySchema,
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
    _count: { openingHours: 7 },
  });

  beforeEach(async () => {
    jest.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([]);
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
    tx.$queryRaw
      .mockResolvedValueOnce([{ total: 2 }])
      .mockResolvedValueOnce([
        { id: 'b2', openUntil: 930 },
        { id: 'b1', openUntil: null },
      ])
      .mockResolvedValueOnce([{ slug: 'gemmayzeh', total: 2 }]);
    prisma.branch.findMany.mockResolvedValue([branch('b1'), branch('b2')]);

    const result = await service.search(branchSearchQuerySchema.parse({}));

    expect(result).toMatchObject({
      total: 2,
      page: 1,
      pageSize: 20,
      areaCounts: { gemmayzeh: 2 },
    });
    expect(result.items.map((item) => item.id)).toEqual(['b2', 'b1']);
    expect(result.items[0]).toMatchObject({
      openUntil: 930,
      hasHours: true,
      restaurant: { id: 'r-b2', name: 'Trattoria Sole' },
      cuisine: { slug: 'italian' },
      tags: [{ slug: 'quiet', name: 'Quiet' }],
    });
    expect(result.items[1]).toMatchObject({ openUntil: null });
  });

  it('says when a branch has no opening hours', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ total: 1 }])
      .mockResolvedValueOnce([{ id: 'b1', openUntil: null }]);
    prisma.branch.findMany.mockResolvedValue([
      { ...branch('b1'), _count: { openingHours: 0 } },
    ]);

    const result = await service.search(branchSearchQuerySchema.parse({}));

    expect(result.items[0]).toMatchObject({ openUntil: null, hasHours: false });
    expect(result.items[0]).not.toHaveProperty('_count');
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
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);

    tx.$queryRaw.mockClear();
    await service.search(branchSearchQuerySchema.parse({ q: 'pizza' }));
    expect(tx.$queryRaw).toHaveBeenCalledTimes(3);
    const [firstQuery] = tx.$queryRaw.mock.calls[0] ?? [];
    expect((firstQuery as TemplateStringsArray).join('')).toContain(
      'pg_trgm.word_similarity_threshold',
    );
  });

  it('skips the page query and the card lookup when nothing matches', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ total: 0 }])
      .mockResolvedValueOnce([{ slug: 'hamra', total: 3 }]);

    const result = await service.search(branchSearchQuerySchema.parse({}));

    expect(result).toMatchObject({
      total: 0,
      items: [],
      areaCounts: { hamra: 3 },
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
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
    // Sunday 20 Dec 2026, 13:20 in Beirut (UTC+2)
    const sundayLunch = new Date('2026-12-20T11:20:00Z');

    const detail = {
      id: 'b1',
      name: 'Cedar & Thyme Achrafieh',
      address: 'Sursock Street, Achrafieh',
      phone: '+961 1 200 101',
      mapUrl: 'https://maps.example/1',
      avgPricePerPerson: 25,
      ratingAvg: 4.5,
      ratingCount: 6,
      restaurant: {
        id: 'r1',
        name: 'Cedar & Thyme',
        claimedAt: new Date('2026-12-01'),
        cuisine: { slug: 'lebanese', name: 'Lebanese' },
        _count: { branches: 2 },
      },
      area: { slug: 'achrafieh', name: 'Achrafieh', city: 'Beirut' },
      tags: [{ tag: { slug: 'terrace', name: 'Terrace' } }],
      openingHours: [
        { dayOfWeek: 0, opensAt: 720, closesAt: 1380 },
        { dayOfWeek: 1, opensAt: 720, closesAt: 1380 },
      ],
    };

    beforeEach(() =>
      prisma.$queryRaw.mockResolvedValue([
        {
          foodAverage: 4.8,
          foodCount: 6,
          serviceAverage: 3.5,
          serviceCount: 2,
          valueAverage: null,
          valueCount: 0,
          quietAverage: null,
          quietCount: 0,
        },
      ]),
    );

    it('returns the branch page with open-now and the branch count', async () => {
      prisma.branch.findFirst.mockResolvedValue(detail);

      const result = await service.findOne('b1', sundayLunch);

      expect(result).toMatchObject({
        id: 'b1',
        restaurant: { id: 'r1', claimed: true, branchCount: 2 },
        cuisine: { slug: 'lebanese' },
        tags: [{ slug: 'terrace', name: 'Terrace' }],
        openUntil: 1380,
        // Service has only 2 ratings, so it isn't shown yet
        scores: {
          food: { average: 4.8, count: 6 },
          service: null,
          value: null,
          quiet: null,
        },
      });
      expect(result.openingHours).toHaveLength(2);
      expect(result).not.toHaveProperty('restaurant.claimedAt');
      expect(result).not.toHaveProperty('restaurant._count');
    });

    it('marks an unclaimed restaurant and a closed branch', async () => {
      prisma.branch.findFirst.mockResolvedValue({
        ...detail,
        restaurant: { ...detail.restaurant, claimedAt: null },
        openingHours: [{ dayOfWeek: 1, opensAt: 720, closesAt: 1380 }],
      });

      const result = await service.findOne('b1', sundayLunch);

      expect(result.restaurant.claimed).toBe(false);
      expect(result.openUntil).toBeNull();
    });

    it('leaves archived branches out, of the page and of the count', async () => {
      prisma.branch.findFirst.mockResolvedValue(detail);

      await service.findOne('b1', sundayLunch);

      const [args] = prisma.branch.findFirst.mock.calls[0] as [
        Prisma.BranchFindFirstArgs,
      ];
      expect(args.where).toEqual({ id: 'b1', archivedAt: null });
      expect(args.select?.restaurant).toMatchObject({
        select: {
          _count: { select: { branches: { where: { archivedAt: null } } } },
        },
      });
    });

    it('answers 404 for an unknown or archived branch', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('listReviews', () => {
    const row = {
      id: 'rev1',
      source: 'DINER',
      authorName: null,
      firstName: 'Maya',
      lastName: 'Member',
      authorReviewCount: 3,
      rating: 5,
      body: 'Lovely',
      createdAt: new Date('2026-12-10'),
      replyBody: null,
      replyCreatedAt: null,
      replyAuthorName: null,
    };

    it('returns the page with the star counts and total', async () => {
      prisma.branch.findFirst.mockResolvedValue({ id: 'b1' });
      tx.$queryRaw
        .mockResolvedValueOnce([
          { rating: 5, count: 8 },
          { rating: 3, count: 3 },
          { rating: 1, count: 1 },
        ])
        .mockResolvedValueOnce([row]);

      const result = await service.listReviews(
        'b1',
        reviewListQuerySchema.parse({ page: '2', sort: 'highest' }),
      );

      expect(result).toMatchObject({
        total: 12,
        starCounts: [1, 0, 3, 0, 8],
        page: 2,
        pageSize: 10,
      });
      expect(result.items[0]).toMatchObject({
        authorName: 'Maya M.',
        authorReviewCount: 3,
        reply: null,
      });
    });

    it('skips the page query when the branch has no reviews', async () => {
      prisma.branch.findFirst.mockResolvedValue({ id: 'b1' });
      tx.$queryRaw.mockResolvedValueOnce([]);

      const result = await service.listReviews(
        'b1',
        reviewListQuerySchema.parse({}),
      );

      expect(result).toMatchObject({
        items: [],
        total: 0,
        starCounts: [0, 0, 0, 0, 0],
      });
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('answers 404 for an unknown or archived branch', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);

      await expect(
        service.listReviews('b1', reviewListQuerySchema.parse({})),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.branch.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'b1', archivedAt: null } }),
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });
});
