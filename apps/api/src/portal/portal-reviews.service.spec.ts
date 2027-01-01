import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@repo/db';
import {
  REVIEW_REPLY_MAX_LENGTH,
  portalReviewReplyRequestSchema,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import {
  ALREADY_REPLIED,
  NOT_IN_INBOX,
  PortalReviewsService,
  REPLY_CHANGED,
  REPLY_NOT_FOUND,
} from './portal-reviews.service';

describe('PortalReviewsService', () => {
  let service: PortalReviewsService;
  const manager = {
    id: 'membership-1',
    restaurantId: 'restaurant-1',
    role: 'MANAGER' as const,
    branchId: 'branch-1',
  };
  const db = {
    review: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn() },
    reviewReply: {
      create: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  const prisma = { forTenant: jest.fn() };

  const REPLIED_AT = new Date('2026-12-28T12:00:00Z');
  const row = {
    id: 'review-1',
    branch: { id: 'branch-1', name: 'Hamra' },
    source: 'DINER',
    authorName: null,
    user: { firstName: 'Maya', lastName: 'Member' },
    rating: 2,
    foodRating: 4,
    serviceRating: 1,
    valueRating: null,
    quietRating: null,
    body: 'Slow on Fridays.',
    createdAt: new Date('2026-12-26T12:00:00Z'),
    editedAt: null,
    reply: null,
  };
  const replyRow = {
    body: 'Sorry about the wait.',
    createdAt: REPLIED_AT,
    updatedAt: REPLIED_AT,
    author: { firstName: 'Rami' },
  };
  const reply = {
    body: 'Sorry about the wait.',
    createdAt: REPLIED_AT,
    updatedAt: REPLIED_AT,
    authorName: 'Rami',
  };
  // What diners see: not deleted, not hidden, on an open branch
  const inInbox = {
    deletedAt: null,
    hiddenAt: null,
    branch: { archivedAt: null },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.forTenant.mockReturnValue(db);
    db.review.findMany.mockResolvedValue([row]);
    db.review.findFirst.mockResolvedValue(row);
    db.review.count.mockResolvedValue(1);
    db.reviewReply.create.mockResolvedValue(replyRow);
    db.reviewReply.updateMany.mockResolvedValue({ count: 1 });
    db.reviewReply.deleteMany.mockResolvedValue({ count: 1 });

    const module = await Test.createTestingModule({
      providers: [
        PortalReviewsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(PortalReviewsService);
  });

  // Every query runs on the caller's own tenant client
  afterEach(() => {
    for (const [scope] of prisma.forTenant.mock.calls as [unknown][]) {
      expect(scope).toBe(manager);
    }
  });

  describe('the request', () => {
    const problems = (body: unknown) =>
      portalReviewReplyRequestSchema
        .safeParse({ body })
        .error?.issues.map(({ message }) => message);

    it('trims the reply and refuses an empty one', () => {
      expect(portalReviewReplyRequestSchema.parse({ body: ' Hi ' })).toEqual({
        body: 'Hi',
      });
      expect(problems('   ')).toEqual(['Write your reply first']);
    });

    it('takes up to 2,000 characters, and no null byte', () => {
      expect(problems('a'.repeat(REVIEW_REPLY_MAX_LENGTH))).toBeUndefined();
      expect(problems('a'.repeat(REVIEW_REPLY_MAX_LENGTH + 1))).toEqual([
        'Keep your reply to 2,000 characters',
      ]);
      expect(problems('Hi\0')).toHaveLength(1);
    });
  });

  describe('list', () => {
    const list = (query: object = {}) =>
      service.list(manager, { status: 'NEEDS_REPLY', page: 1, ...query });

    it('lists the reviews waiting for a reply, newest first', async () => {
      await list({ page: 3 });
      expect(db.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { ...inInbox, reply: { is: null } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: 20,
          take: 10,
        }),
      );
    });

    it('lists the answered ones, for one branch', async () => {
      await list({ status: 'REPLIED', branchId: 'branch-1' });
      expect(db.review.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { ...inInbox, reply: { isNot: null }, branchId: 'branch-1' },
        }),
      );
    });

    it('counts both tabs, and gives the open one as the total', async () => {
      db.review.count.mockImplementation(
        ({ where }: { where: Prisma.ReviewWhereInput }) =>
          Promise.resolve(where.reply && 'is' in where.reply ? 12 : 3),
      );
      const counts = { needsReply: 12, replied: 3 };
      expect(await list()).toMatchObject({ total: 12, counts });
      expect(await list({ status: 'REPLIED' })).toMatchObject({
        total: 3,
        counts,
      });
    });

    it('shows authors as diners see them, and who replied', async () => {
      db.review.findMany.mockResolvedValue([
        { ...row, reply: replyRow },
        { ...row, source: 'IMPORT', authorName: 'Karl M.', user: null },
      ]);
      const { items } = await list({ status: 'REPLIED' });
      expect(items).toEqual([
        {
          id: 'review-1',
          branch: { id: 'branch-1', name: 'Hamra' },
          authorName: 'Maya M.',
          rating: 2,
          foodRating: 4,
          serviceRating: 1,
          valueRating: null,
          quietRating: null,
          body: 'Slow on Fridays.',
          createdAt: row.createdAt,
          editedAt: null,
          reply,
        },
        expect.objectContaining({ authorName: 'Karl M.', reply: null }),
      ]);
    });
  });

  describe('reply', () => {
    const send = () =>
      service.reply(manager, 'user-1', 'review-1', { body: reply.body });

    it('saves the reply under the caller and answers with the review', async () => {
      expect(await send()).toMatchObject({ id: 'review-1', reply });
      expect(db.reviewReply.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            reviewId: 'review-1',
            restaurantId: 'restaurant-1',
            authorId: 'user-1',
            body: reply.body,
          },
        }),
      );
    });

    it('answers 404 for a review outside the inbox, and saves nothing', async () => {
      db.review.findFirst.mockResolvedValue(null);
      await expect(send()).rejects.toEqual(new NotFoundException(NOT_IN_INBOX));
      expect(db.review.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'review-1', ...inInbox } }),
      );
      expect(db.reviewReply.create).not.toHaveBeenCalled();
    });

    it('refuses a second reply', async () => {
      db.reviewReply.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      await expect(send()).rejects.toEqual(
        new ConflictException(ALREADY_REPLIED),
      );
    });

    it('doesn’t take another failure for a second reply', async () => {
      db.reviewReply.create.mockRejectedValue(new Error('db down'));
      await expect(send()).rejects.toThrow('db down');
    });
  });

  describe('editReply', () => {
    // As the caller saw the reply when they opened it
    const edit = () =>
      service.editReply(manager, 'user-2', 'review-1', {
        body: 'Come back.',
        updatedAt: REPLIED_AT.toISOString(),
      });

    it('changes the text, signed by whoever edited it', async () => {
      db.review.findFirst.mockResolvedValue({
        ...row,
        reply: {
          ...replyRow,
          body: 'Come back.',
          author: { firstName: 'Lina' },
        },
      });
      expect(await edit()).toMatchObject({
        reply: { body: 'Come back.', authorName: 'Lina' },
      });
      expect(db.reviewReply.updateMany).toHaveBeenCalledWith({
        where: {
          reviewId: 'review-1',
          updatedAt: REPLIED_AT,
          review: inInbox,
        },
        data: { body: 'Come back.', authorId: 'user-2' },
      });
    });

    it('refuses to undo a change made since the caller opened it', async () => {
      db.reviewReply.updateMany.mockResolvedValue({ count: 0 });
      db.review.findFirst.mockResolvedValue({ ...row, reply: replyRow });
      await expect(edit()).rejects.toEqual(
        new ConflictException(REPLY_CHANGED),
      );
    });

    it('answers 404 once the reply, or its review, is gone', async () => {
      db.reviewReply.updateMany.mockResolvedValue({ count: 0 });
      await expect(edit()).rejects.toEqual(
        new NotFoundException(REPLY_NOT_FOUND),
      );
      db.review.findFirst.mockResolvedValue(null);
      await expect(edit()).rejects.toEqual(new NotFoundException(NOT_IN_INBOX));
    });
  });

  describe('removeReply', () => {
    // As the caller saw the reply when they chose to delete it
    const remove = () =>
      service.removeReply(manager, 'review-1', {
        updatedAt: REPLIED_AT.toISOString(),
      });

    it('deletes the reply', async () => {
      await remove();
      expect(db.reviewReply.deleteMany).toHaveBeenCalledWith({
        where: {
          reviewId: 'review-1',
          updatedAt: REPLIED_AT,
          review: inInbox,
        },
      });
    });

    it('refuses to delete a text the caller hasn’t seen', async () => {
      db.reviewReply.deleteMany.mockResolvedValue({ count: 0 });
      db.review.findFirst.mockResolvedValue({ ...row, reply: replyRow });
      await expect(remove()).rejects.toEqual(
        new ConflictException(REPLY_CHANGED),
      );
    });

    it('answers 404 once the reply, or its review, is gone', async () => {
      db.reviewReply.deleteMany.mockResolvedValue({ count: 0 });
      await expect(remove()).rejects.toEqual(
        new NotFoundException(REPLY_NOT_FOUND),
      );
      db.review.findFirst.mockResolvedValue(null);
      await expect(remove()).rejects.toEqual(
        new NotFoundException(NOT_IN_INBOX),
      );
    });
  });
});
