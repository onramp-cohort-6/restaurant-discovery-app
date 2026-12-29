import {
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  REVIEW_BODY_MAX_LENGTH,
  reviewCreateRequestSchema,
  reviewUpdateRequestSchema,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { REVIEW_INTERVAL_MS, ReviewsService } from './reviews.service';

const NOW = new Date('2026-12-21T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

describe('ReviewsService', () => {
  let service: ReviewsService;
  const prisma = {
    actingAs: jest.fn(),
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn<
      Promise<number>,
      [TemplateStringsArray, ...string[]]
    >(),
    branch: { findFirst: jest.fn() },
    membership: { findUnique: jest.fn() },
    review: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    reviewSummary: { deleteMany: jest.fn() },
    branchEmbedding: { deleteMany: jest.fn() },
  };
  const embeddings = { queueBranch: jest.fn() };

  const input = { rating: 4, quietRating: 2, body: 'Great carbonara.' };
  const changes = { ...input, body: 'It went downhill.' };
  const row = {
    id: 'review-1',
    branch: {
      id: 'branch-1',
      name: 'Bella Roma Downtown',
      restaurantId: 'restaurant-1',
      archivedAt: null,
    },
    rating: 4,
    foodRating: null,
    serviceRating: null,
    valueRating: null,
    quietRating: 2,
    body: 'Great carbonara.',
    hiddenAt: null,
    createdAt: new Date('2026-12-19T12:00:00Z'),
    editedAt: null,
    reply: null,
  };
  // The review as lockOwnReview() reads it under the lock
  const own = { ...row, branchId: 'branch-1', restaurantId: 'restaurant-1' };

  const firstCall = (mock: jest.Mock) =>
    mock.mock.invocationCallOrder[0] ?? NaN;
  // The raw statement containing `text`: its parameters, and when it ran
  const rawCall = (text: string) => {
    const index = prisma.$executeRaw.mock.calls.findIndex(([sql]) =>
      sql.join('?').includes(text),
    );
    const [sql, ...values] = prisma.$executeRaw.mock.calls[index] ?? [];
    return {
      sql: sql?.join('?') ?? '',
      values,
      order: prisma.$executeRaw.mock.invocationCallOrder[index] ?? NaN,
    };
  };
  const ratingSql = () => rawCall('UPDATE "Branch"').sql;

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    prisma.actingAs.mockReturnValue(prisma);
    prisma.$transaction.mockImplementation(
      (run: (tx: typeof prisma) => unknown) => run(prisma),
    );
    prisma.$queryRaw.mockResolvedValue([
      { id: 'branch-1', restaurantId: 'restaurant-1', archivedAt: null },
    ]);
    prisma.membership.findUnique.mockResolvedValue(null);
    prisma.review.findFirst.mockResolvedValue(null);
    prisma.review.create.mockResolvedValue(row);
    prisma.review.update.mockResolvedValue(row);
    embeddings.queueBranch.mockResolvedValue(undefined);

    const module = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EmbeddingsService, useValue: embeddings },
      ],
    }).compile();
    service = module.get(ReviewsService);
  });

  describe('the request', () => {
    const accepts = (review: object) =>
      reviewCreateRequestSchema.safeParse(review).success;

    it.each([
      ['a rating and a text', true, { rating: 5, body: 'Good' }],
      ['a score left empty', true, { rating: 5, foodRating: null, body: 'a' }],
      ['no rating', false, { body: 'Good' }],
      ['0 stars', false, { rating: 0, body: 'Good' }],
      ['6 stars', false, { rating: 6, body: 'Good' }],
      ['half a star', false, { rating: 4.5, body: 'Good' }],
      ['a 6-star score', false, { rating: 5, quietRating: 6, body: 'Good' }],
      ['no text', false, { rating: 5 }],
      ['only spaces', false, { rating: 5, body: '  \n ' }],
      ['a null byte', false, { rating: 5, body: 'a\0b' }],
    ])('with %s: accepted is %s', (_name, valid, review) => {
      expect(accepts(review)).toBe(valid);
    });

    it('takes up to 2,000 characters', () => {
      const body = 'x'.repeat(REVIEW_BODY_MAX_LENGTH);
      expect(REVIEW_BODY_MAX_LENGTH).toBe(2_000);
      expect(accepts({ rating: 5, body })).toBe(true);
      expect(accepts({ rating: 5, body: `${body}x` })).toBe(false);
    });

    it('drops the columns a diner may not set', () => {
      expect(
        reviewCreateRequestSchema.parse({
          ...input,
          userId: 'someone-else',
          restaurantId: 'restaurant-2',
          hiddenAt: null,
        }),
      ).toEqual(input);
    });

    it('needs at least one change to edit, and leaves the rest alone', () => {
      expect(reviewUpdateRequestSchema.safeParse({}).success).toBe(false);
      expect(reviewUpdateRequestSchema.parse({ rating: 2 })).toEqual({
        rating: 2,
      });
      expect(reviewUpdateRequestSchema.parse({ foodRating: null })).toEqual({
        foodRating: null,
      });
    });
  });

  describe('create', () => {
    it('saves the review under the caller and the branch’s restaurant', async () => {
      const review = await service.create('user-1', 'branch-1', input, NOW);

      expect(prisma.review.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            ...input,
            userId: 'user-1',
            branchId: 'branch-1',
            restaurantId: 'restaurant-1',
          },
        }),
      );
      expect(review).toMatchObject({
        id: 'review-1',
        branch: {
          id: 'branch-1',
          restaurantId: 'restaurant-1',
          archived: false,
        },
        hidden: false,
      });
    });

    it('locks the branch, then checks, saves and works out the rating', async () => {
      await service.create('user-1', 'branch-1', input, NOW);

      const order = [
        prisma.$queryRaw,
        prisma.review.findFirst,
        prisma.review.create,
        prisma.$executeRaw,
      ].map(firstCall);
      expect(order).toEqual([...order].sort((a, b) => a - b));
      expect(
        (prisma.$queryRaw.mock.calls[0] as [string[]])[0].join('?'),
      ).toMatch(/FROM "Branch"[\s\S]*FOR UPDATE/);
    });

    it.each([
      ['an unknown branch', []],
      [
        'an archived branch',
        [{ id: 'branch-1', restaurantId: 'restaurant-1', archivedAt: NOW }],
      ],
    ])('answers 404 for %s', async (_name, rows) => {
      prisma.$queryRaw.mockResolvedValue(rows);
      await expect(
        service.create('user-1', 'branch-1', input, NOW),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it('refuses an owner or manager of the restaurant, whatever the branch', async () => {
      prisma.membership.findUnique.mockResolvedValue({ id: 'membership-1' });
      await expect(
        service.create('user-1', 'branch-1', input, NOW),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.membership.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId_restaurantId: {
              userId: 'user-1',
              restaurantId: 'restaurant-1',
            },
          },
        }),
      );
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it('refuses a second review of the branch within 7 days', async () => {
      prisma.review.findFirst.mockResolvedValue(row);
      await expect(
        service.create('user-1', 'branch-1', input, NOW),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.review.create).not.toHaveBeenCalled();
    });

    it('looks at the last 7 days, deleted and hidden reviews included', async () => {
      await service.create('user-1', 'branch-1', input, NOW);
      expect(REVIEW_INTERVAL_MS).toBe(7 * DAY);
      // Exactly these conditions: a filter on deletedAt or hiddenAt would let a
      // diner delete a review and post it again
      expect(prisma.review.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: 'user-1',
            branchId: 'branch-1',
            createdAt: { gt: new Date('2026-12-14T12:00:00Z') },
          },
        }),
      );
    });
  });

  describe('update', () => {
    beforeEach(() => prisma.review.findFirst.mockResolvedValue(own));

    it('changes only what was sent, and marks the review as edited', async () => {
      await service.update('user-1', 'review-1', { rating: 2 }, NOW);
      expect(prisma.review.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'review-1', restaurantId: 'restaurant-1' },
          data: { rating: 2, editedAt: NOW },
        }),
      );
    });

    it.each([
      ['the review as it is', false, input],
      ['an empty score left empty', false, { foodRating: null }],
      ['a new score', true, { foodRating: 4 }],
      ['a cleared score', true, { quietRating: null }],
      ['a new text', true, changes],
    ])('sent %s: saves is %s', async (_name, saves, sent) => {
      const review = await service.update('user-1', 'review-1', sent, NOW);

      expect(review).toMatchObject({ id: 'review-1', editedAt: null });
      for (const step of [
        prisma.review.update,
        prisma.reviewSummary.deleteMany,
        prisma.branchEmbedding.deleteMany,
        embeddings.queueBranch,
      ]) {
        expect(step).toHaveBeenCalledTimes(saves ? 1 : 0);
      }
      // The insight, the review's analysis and the rating
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(saves ? 3 : 0);
    });

    it('deletes the stored AI output that could quote the old text', async () => {
      await service.update('user-1', 'review-1', changes, NOW);

      const branch = { branchId: 'branch-1', restaurantId: 'restaurant-1' };
      expect(prisma.reviewSummary.deleteMany).toHaveBeenCalledWith({
        where: branch,
      });
      expect(prisma.branchEmbedding.deleteMany).toHaveBeenCalledWith({
        where: branch,
      });
      // Through functions: row-level security hides these rows from the diner
      expect(rawCall('clear_branch_insight').values).toEqual([
        'branch-1',
        'restaurant-1',
        '2026-12-01',
      ]);
      expect(rawCall('clear_review_analysis').values).toEqual([
        'review-1',
        'restaurant-1',
      ]);
    });

    it('refuses a review an admin hid, even while the request waited', async () => {
      prisma.review.findFirst
        .mockResolvedValueOnce({ branchId: 'branch-1' })
        .mockResolvedValueOnce({ ...own, hiddenAt: NOW });
      await expect(
        service.update('user-1', 'review-1', input, NOW),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(firstCall(prisma.$queryRaw)).toBeLessThan(
        prisma.review.findFirst.mock.invocationCallOrder[1] ?? NaN,
      );
      expect(prisma.review.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    beforeEach(() => prisma.review.findFirst.mockResolvedValue(own));

    it('keeps the row, marked as deleted', async () => {
      await service.remove('user-1', 'review-1', NOW);
      expect(prisma.review.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { deletedAt: NOW } }),
      );
    });

    it('deletes the summary, the vector and that month’s insight', async () => {
      await service.remove('user-1', 'review-1', NOW);
      expect(prisma.reviewSummary.deleteMany).toHaveBeenCalledTimes(1);
      expect(prisma.branchEmbedding.deleteMany).toHaveBeenCalledTimes(1);
      expect(rawCall('clear_branch_insight').values).toEqual([
        'branch-1',
        'restaurant-1',
        '2026-12-01',
      ]);
    });

    it('lets the author delete a review an admin hid', async () => {
      prisma.review.findFirst.mockResolvedValue({ ...own, hiddenAt: NOW });
      await service.remove('user-1', 'review-1', NOW);
      expect(prisma.review.update).toHaveBeenCalled();
    });
  });

  // What editing and deleting have in common
  describe.each([
    ['update', () => service.update('user-1', 'review-1', changes, NOW)],
    ['remove', () => service.remove('user-1', 'review-1', NOW)],
  ])('%s', (_name, run) => {
    beforeEach(() => prisma.review.findFirst.mockResolvedValue(own));

    it('locks the branch before any change', async () => {
      await run();
      const lock = firstCall(prisma.$queryRaw);
      for (const change of [
        prisma.review.update,
        prisma.reviewSummary.deleteMany,
        prisma.branchEmbedding.deleteMany,
        prisma.$executeRaw,
      ]) {
        expect(lock).toBeLessThan(firstCall(change));
      }
    });

    it('works out the rating again from the visible reviews', async () => {
      await run();
      expect(ratingSql()).toContain('FROM "VisibleReview"');
      expect(firstCall(prisma.review.update)).toBeLessThan(
        firstCall(prisma.$executeRaw),
      );
    });

    it('only finds the caller’s own review', async () => {
      prisma.review.findFirst.mockResolvedValue(null);
      await expect(run()).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.review.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'review-1', userId: 'user-1' },
        }),
      );
      expect(prisma.review.update).not.toHaveBeenCalled();
    });

    it('answers 404 once the review is deleted', async () => {
      prisma.review.findFirst
        .mockResolvedValueOnce({ branchId: 'branch-1' })
        .mockResolvedValueOnce(null);
      await expect(run()).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.review.findFirst).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { id: 'review-1', userId: 'user-1', deletedAt: null },
        }),
      );
    });

    it('refuses staff, also for a review from before they ran the place', async () => {
      prisma.membership.findUnique.mockResolvedValue({ id: 'membership-1' });
      await expect(run()).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.review.update).not.toHaveBeenCalled();
      expect(embeddings.queueBranch).not.toHaveBeenCalled();
    });

    it('queues the branch’s vector once the change has committed', async () => {
      let committed = false;
      prisma.$transaction.mockImplementation(
        async (work: (tx: typeof prisma) => Promise<unknown>) => {
          const result = await work(prisma);
          expect(embeddings.queueBranch).not.toHaveBeenCalled();
          committed = true;
          return result;
        },
      );
      await run();
      expect(committed).toBe(true);
      expect(embeddings.queueBranch).toHaveBeenCalledWith(
        'branch-1',
        'restaurant-1',
      );
    });

    it('stands even if Redis is down', async () => {
      embeddings.queueBranch.mockRejectedValue(new Error('Redis is down'));
      await expect(run()).resolves.not.toThrow();
    });
  });

  describe('findMine', () => {
    it('lists the caller’s reviews, hidden ones too but not deleted ones', async () => {
      prisma.review.findMany.mockResolvedValue([{ ...row, hiddenAt: NOW }]);
      prisma.review.count.mockResolvedValue(11);

      const result = await service.findMine('user-1', { page: 2 });

      expect(prisma.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1', deletedAt: null },
          skip: 10,
          take: 10,
        }),
      );
      expect(result).toMatchObject({ total: 11, page: 2, pageSize: 10 });
      expect(result.items[0]?.hidden).toBe(true);
    });

    it('shows the restaurant’s reply, with who wrote it', async () => {
      const reply = { body: 'Thank you!', createdAt: NOW };
      prisma.review.findMany.mockResolvedValue([
        { ...row, reply: { ...reply, author: { name: 'Rami Aoun' } } },
        { ...row, reply: { ...reply, author: null } }, // Account deleted
        row,
      ]);
      prisma.review.count.mockResolvedValue(3);

      const { items } = await service.findMine('user-1', { page: 1 });

      expect(items.map((item) => item.reply)).toEqual([
        { ...reply, authorName: 'Rami' },
        { ...reply, authorName: null },
        null,
      ]);
    });
  });

  describe('checkEligibility', () => {
    beforeEach(() =>
      prisma.branch.findFirst.mockResolvedValue({
        id: 'branch-1',
        name: 'Bella Roma Downtown',
        area: { name: 'Downtown' },
        address: 'Foch Street',
        restaurantId: 'restaurant-1',
      }),
    );
    const check = () => service.checkEligibility('user-1', 'branch-1', NOW);

    it('lets a diner write when they haven’t in the last 7 days', async () => {
      expect(await check()).toEqual({
        branch: {
          id: 'branch-1',
          name: 'Bella Roma Downtown',
          area: { name: 'Downtown' },
          address: 'Foch Street',
        },
        status: 'ALLOWED',
        nextReviewAt: null,
        recentReview: null,
      });
    });

    it('says when they can write again, with the review to edit until then', async () => {
      prisma.review.findFirst.mockResolvedValue({ ...row, deletedAt: null });
      expect(await check()).toMatchObject({
        status: 'TOO_SOON',
        nextReviewAt: new Date('2026-12-26T12:00:00Z'),
        recentReview: { id: 'review-1' },
      });
    });

    it('doesn’t hand back a review they deleted', async () => {
      prisma.review.findFirst.mockResolvedValue({ ...row, deletedAt: NOW });
      expect(await check()).toMatchObject({
        status: 'TOO_SOON',
        recentReview: null,
      });
    });

    it('tells staff it’s their own restaurant', async () => {
      prisma.membership.findUnique.mockResolvedValue({ id: 'membership-1' });
      expect(await check()).toMatchObject({ status: 'OWN_RESTAURANT' });
    });

    it('answers 404 for an unknown or archived branch', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);
      await expect(check()).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.branch.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'branch-1', archivedAt: null },
        }),
      );
    });
  });
});
