import { createHash } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { AiService } from '../ai/ai.service';
import { buildBranchDocument } from './branch-document';
import { EMBEDDINGS_QUEUE } from './embeddings.constants';
import { EmbeddingsService } from './embeddings.service';

describe('EmbeddingsService', () => {
  let service: EmbeddingsService;
  const prisma = {
    branch: { findFirst: jest.fn(), findMany: jest.fn() },
    branchEmbedding: { deleteMany: jest.fn() },
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const ai = { isEnabled: true, embed: jest.fn() };
  const queue = { add: jest.fn(), addBulk: jest.fn() };
  const ids = { branchId: 'branch-1', restaurantId: 'restaurant-1' };
  const branch = {
    name: 'Sakura Lane',
    avgPricePerPerson: null,
    archivedAt: null,
    area: { name: 'Mar Mikhael', city: 'Beirut' },
    restaurant: {
      name: 'Sakura',
      description: null,
      cuisine: { name: 'Japanese' },
    },
    tags: [],
    reviewSummary: null,
  };
  const hash = createHash('sha256')
    .update(buildBranchDocument(branch))
    .digest('hex');

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    ai.isEnabled = true;
    // The transaction client is the same mock
    prisma.$transaction.mockImplementation(
      (run: (tx: typeof prisma) => Promise<unknown>) => run(prisma),
    );
    ai.embed.mockResolvedValue([Array<number>(1536).fill(0.1)]);

    const module = await Test.createTestingModule({
      providers: [
        EmbeddingsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AiService, useValue: ai },
        { provide: getQueueToken(EMBEDDINGS_QUEUE), useValue: queue },
      ],
    }).compile();
    service = module.get(EmbeddingsService);
  });

  describe('embedBranch', () => {
    it('reads the branch within its restaurant, then embeds and saves it', async () => {
      prisma.branch.findFirst
        .mockResolvedValueOnce({ ...branch, embedding: null })
        .mockResolvedValueOnce(branch);

      await expect(service.embedBranch(ids)).resolves.toBe('embedded');
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1); // the branch lock
      expect(prisma.branch.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'branch-1', restaurantId: 'restaurant-1' },
        }),
      );
      expect(ai.embed).toHaveBeenCalledWith([buildBranchDocument(branch)]);
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        'its text changed (a moderated review removed the summary)',
        { ...branch, name: 'Sakura Lane 2' },
      ],
      ['it was archived', { ...branch, archivedAt: new Date() }],
      ['it was deleted', null],
    ])(
      'does not save the vector and queues the branch again when, during the OpenAI call, %s',
      async (_name, current) => {
        prisma.branch.findFirst
          .mockResolvedValueOnce({ ...branch, embedding: null })
          .mockResolvedValueOnce(current);

        await expect(service.embedBranch(ids)).resolves.toBe('stale');
        expect(ai.embed).toHaveBeenCalledTimes(1);
        expect(prisma.$executeRaw).not.toHaveBeenCalled();
        expect(queue.add).toHaveBeenCalledWith('embed-branch', ids);
      },
    );

    it('skips OpenAI when the page text has not changed', async () => {
      prisma.branch.findFirst.mockResolvedValue({
        ...branch,
        embedding: { sourceHash: hash, model: 'text-embedding-3-small' },
      });

      await expect(service.embedBranch(ids)).resolves.toBe('unchanged');
      expect(ai.embed).not.toHaveBeenCalled();
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('embeds again when the vector came from another model', async () => {
      prisma.branch.findFirst
        .mockResolvedValueOnce({
          ...branch,
          embedding: { sourceHash: hash, model: 'an-older-model' },
        })
        .mockResolvedValueOnce(branch);
      await expect(service.embedBranch(ids)).resolves.toBe('embedded');
    });

    it.each([
      ['an archived branch', { ...branch, archivedAt: new Date() }],
      ['a deleted branch', null],
    ])(
      'removes the vector of %s once it is still so under the branch lock',
      async (_name, row) => {
        prisma.branch.findFirst.mockResolvedValue(row);

        await expect(service.embedBranch(ids)).resolves.toBe('removed');
        expect(prisma.$queryRaw).toHaveBeenCalledTimes(1); // the branch lock
        expect(prisma.branch.findFirst).toHaveBeenLastCalledWith(
          expect.objectContaining({
            where: { id: 'branch-1', restaurantId: 'restaurant-1' },
          }),
        );
        expect(prisma.branchEmbedding.deleteMany).toHaveBeenCalledWith({
          where: ids,
        });
        expect(ai.embed).not.toHaveBeenCalled();
        expect(queue.add).not.toHaveBeenCalled();
      },
    );

    it('keeps the vector and queues the branch again when the owner restored it before the delete', async () => {
      prisma.branch.findFirst
        .mockResolvedValueOnce({ ...branch, archivedAt: new Date() })
        .mockResolvedValueOnce({ archivedAt: null });

      await expect(service.embedBranch(ids)).resolves.toBe('stale');
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1); // the branch lock
      expect(prisma.branchEmbedding.deleteMany).not.toHaveBeenCalled();
      expect(ai.embed).not.toHaveBeenCalled();
      expect(queue.add).toHaveBeenCalledWith('embed-branch', ids);
    });
  });

  describe('queueing', () => {
    it('queues one branch with its restaurant', async () => {
      await service.queueBranch('branch-1', 'restaurant-1');
      expect(queue.add).toHaveBeenCalledWith('embed-branch', ids);
    });

    it('queues every live branch and every archived branch with a vector, deleting nothing itself', async () => {
      prisma.branch.findMany.mockResolvedValue([
        { id: 'branch-1', restaurantId: 'restaurant-1' },
        { id: 'branch-archived', restaurantId: 'restaurant-1' },
      ]);

      await expect(service.queueAllBranches()).resolves.toBe(2);
      // An archived branch's vector goes through its job's locked recheck
      expect(prisma.branchEmbedding.deleteMany).not.toHaveBeenCalled();
      expect(prisma.branch.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [{ archivedAt: null }, { embedding: { isNot: null } }],
          },
        }),
      );
      expect(queue.addBulk).toHaveBeenCalledWith([
        { name: 'embed-branch', data: ids },
        {
          name: 'embed-branch',
          data: { branchId: 'branch-archived', restaurantId: 'restaurant-1' },
        },
      ]);
    });

    it('queues every live branch of one restaurant', async () => {
      prisma.branch.findMany.mockResolvedValue([
        { id: 'branch-1', restaurantId: 'restaurant-1' },
        { id: 'branch-2', restaurantId: 'restaurant-1' },
      ]);

      await expect(service.queueRestaurant('restaurant-1')).resolves.toBe(2);
      expect(prisma.branch.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { restaurantId: 'restaurant-1', archivedAt: null },
        }),
      );
      expect(queue.addBulk).toHaveBeenCalledWith([
        { name: 'embed-branch', data: ids },
        {
          name: 'embed-branch',
          data: { branchId: 'branch-2', restaurantId: 'restaurant-1' },
        },
      ]);
    });

    it('adds no jobs when a restaurant has no live branches', async () => {
      prisma.branch.findMany.mockResolvedValue([]);
      await expect(service.queueRestaurant('restaurant-1')).resolves.toBe(0);
      expect(queue.addBulk).not.toHaveBeenCalled();
    });

    it('queues nothing while AI is turned off', async () => {
      ai.isEnabled = false;
      await service.queueBranch('branch-1', 'restaurant-1');
      await expect(service.queueAllBranches()).resolves.toBe(0);
      await expect(service.queueRestaurant('restaurant-1')).resolves.toBe(0);
      expect(queue.add).not.toHaveBeenCalled();
      expect(queue.addBulk).not.toHaveBeenCalled();
    });
  });
});
