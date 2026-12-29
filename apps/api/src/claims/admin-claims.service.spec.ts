import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AdminClaimsService } from './admin-claims.service';
import { CLAIMS_QUEUE } from './claims.constants';

describe('AdminClaimsService', () => {
  let service: AdminClaimsService;
  const prisma = {
    actingAs: jest.fn(),
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    restaurant: { updateMany: jest.fn() },
    membership: { findFirst: jest.fn(), create: jest.fn() },
    claim: { findUnique: jest.fn(), updateMany: jest.fn() },
    claimDocument: { findFirst: jest.fn() },
  };
  const storage = { getDownloadUrl: jest.fn() };
  const queue = { add: jest.fn() };
  // The claim as the admin saw it
  const updatedAt = new Date('2026-12-20T10:00:00.000Z');
  const seen = { updatedAt: updatedAt.toISOString() };
  const changed =
    'This claim changed since you opened it. Refresh and check again.';

  const claim = {
    id: 'claim-1',
    status: 'PENDING',
    restaurantId: 'restaurant-1',
    claimantId: 'user-1',
    claimant: {
      id: 'user-1',
      firstName: 'Maya',
      lastName: 'Haddad',
      email: 'maya@example.com',
    },
    restaurant: {
      id: 'restaurant-1',
      name: 'Bella Roma',
      claimedAt: null,
      _count: { claims: 2 }, // This claim and one other
    },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    prisma.actingAs.mockReturnValue(prisma);
    prisma.$transaction.mockImplementation(
      (run: (tx: typeof prisma) => unknown) => run(prisma),
    );
    prisma.$queryRaw.mockResolvedValue([{ role: 'MEMBER', suspendedAt: null }]);
    prisma.claim.findUnique.mockResolvedValue(claim);
    prisma.claim.updateMany.mockResolvedValue({ count: 1 });
    prisma.restaurant.updateMany.mockResolvedValue({ count: 1 });
    prisma.membership.findFirst.mockResolvedValue(null);

    const module = await Test.createTestingModule({
      providers: [
        AdminClaimsService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
        { provide: getQueueToken(CLAIMS_QUEUE), useValue: queue },
      ],
    }).compile();
    service = module.get(AdminClaimsService);
  });

  describe('approve', () => {
    it('creates the owner, rejects the others and queues the backfill', async () => {
      await service.approve('admin-1', 'claim-1', seen);

      expect(prisma.claim.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'claim-1',
            status: { in: ['PENDING', 'NEEDS_INFO'] },
            updatedAt,
          },
        }),
      );
      expect(prisma.membership.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          restaurantId: 'restaurant-1',
          role: 'OWNER',
        },
      });
      expect(prisma.claim.updateMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: {
            restaurantId: 'restaurant-1',
            id: { not: 'claim-1' },
            status: { in: ['PENDING', 'NEEDS_INFO'] },
          },
          data: expect.objectContaining({ status: 'REJECTED' }) as unknown,
        }),
      );
      expect(queue.add).toHaveBeenCalledWith(
        'backfill-reviews',
        { restaurantId: 'restaurant-1' },
        { jobId: 'backfill-reviews-restaurant-1' },
      );
    });

    it.each([
      [
        'the restaurant is already claimed',
        () => prisma.restaurant.updateMany.mockResolvedValue({ count: 0 }),
      ],
      [
        'the claim was already decided',
        () => {
          prisma.claim.updateMany.mockResolvedValue({ count: 0 });
          prisma.claim.findUnique
            .mockResolvedValueOnce(claim)
            .mockResolvedValueOnce({ status: 'REJECTED' });
        },
      ],
      [
        'the claimant joined a restaurant meanwhile',
        () => prisma.membership.findFirst.mockResolvedValue({ id: 'm-1' }),
      ],
      [
        'the claimant is suspended',
        () =>
          prisma.$queryRaw.mockResolvedValue([
            { role: 'MEMBER', suspendedAt: new Date() },
          ]),
      ],
    ])('refuses when %s', async (_name, setUp) => {
      setUp();
      await expect(
        service.approve('admin-1', 'claim-1', seen),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.membership.create).not.toHaveBeenCalled();
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('does not wait for the queue', async () => {
      queue.add.mockReturnValue(new Promise(() => {})); // Redis is down
      await expect(
        service.approve('admin-1', 'claim-1', seen),
      ).resolves.toMatchObject({ id: 'claim-1' });
    });

    it('still succeeds when the backfill cannot be queued', async () => {
      queue.add.mockRejectedValue(new Error('Redis is down'));
      await expect(
        service.approve('admin-1', 'claim-1', seen),
      ).resolves.toMatchObject({ id: 'claim-1' });
    });
  });

  describe('a claim that changed since the admin opened it', () => {
    beforeEach(() => {
      // The claimant added documents: still open, but a newer updatedAt
      prisma.claim.updateMany.mockResolvedValue({ count: 0 });
      prisma.claim.findUnique.mockResolvedValue(claim);
    });

    it('is not approved, and nobody becomes its owner', async () => {
      await expect(service.approve('admin-1', 'claim-1', seen)).rejects.toThrow(
        changed,
      );
      expect(prisma.membership.create).not.toHaveBeenCalled();
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('is not rejected', async () => {
      await expect(
        service.reject('admin-1', 'claim-1', { ...seen, reason: 'No proof' }),
      ).rejects.toThrow(changed);
      expect(prisma.claim.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'claim-1',
            status: { in: ['PENDING', 'NEEDS_INFO'] },
            updatedAt,
          },
        }),
      );
    });

    it('gets no new request for proof', async () => {
      await expect(
        service.requestInfo('admin-1', 'claim-1', {
          ...seen,
          reason: 'Send the certificate',
        }),
      ).rejects.toThrow(changed);
    });
  });

  it('only asks for more proof on a pending claim', async () => {
    prisma.claim.updateMany.mockResolvedValue({ count: 0 });
    prisma.claim.findUnique.mockResolvedValue({ status: 'NEEDS_INFO' });
    await expect(
      service.requestInfo('admin-1', 'claim-1', {
        ...seen,
        reason: 'Send the certificate',
      }),
    ).rejects.toThrow('This claim is already waiting for more proof.');
    expect(prisma.claim.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'claim-1', status: 'PENDING', updatedAt },
      }),
    );
  });

  it('answers 404 when rejecting an unknown claim', async () => {
    prisma.claim.updateMany.mockResolvedValue({ count: 0 });
    prisma.claim.findUnique.mockResolvedValue(null);
    await expect(
      service.reject('admin-1', 'claim-x', { ...seen, reason: 'No proof' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('names the claimant in full', async () => {
    expect((await service.findOne('claim-1')).claimant).toEqual({
      id: 'user-1',
      name: 'Maya Haddad',
      email: 'maya@example.com',
    });
  });

  it('counts the other open claims on the restaurant', async () => {
    const result = await service.findOne('claim-1');
    expect(result.competingClaims).toBe(1);
    expect(result.restaurant).not.toHaveProperty('_count');
  });

  it('only signs a document that belongs to the claim', async () => {
    prisma.claimDocument.findFirst.mockResolvedValue(null);
    await expect(
      service.getDocumentUrl('claim-1', 'document-of-another-claim'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.getDownloadUrl).not.toHaveBeenCalled();
  });
});
