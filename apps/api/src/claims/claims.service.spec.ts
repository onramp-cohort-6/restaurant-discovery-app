import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { claimCreateRequestSchema } from '@repo/contracts';
import { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ClaimsService } from './claims.service';

describe('ClaimsService', () => {
  let service: ClaimsService;
  const prisma = {
    actingAs: jest.fn(),
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    restaurant: { findUnique: jest.fn() },
    membership: { findFirst: jest.fn() },
    claim: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const storage = { upload: jest.fn(), deleteObject: jest.fn() };

  const input = {
    restaurantId: 'restaurant-1',
    businessName: 'Bella Roma SARL',
    registrationNumber: 'CR-1',
    contactPhone: '+961 1 234 567',
  };
  const file = { buffer: Buffer.from('%PDF-'), originalname: 'سجل.pdf' };
  const stored = { key: 'claims/key', contentType: 'application/pdf', size: 5 };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    prisma.actingAs.mockReturnValue(prisma);
    prisma.$transaction.mockImplementation(
      (run: (tx: typeof prisma) => unknown) => run(prisma),
    );
    prisma.restaurant.findUnique.mockResolvedValue({ claimedAt: null });
    // Read twice: the restaurant, then the claimant
    prisma.$queryRaw.mockResolvedValue([
      { claimedAt: null, role: 'MEMBER', suspendedAt: null },
    ]);
    prisma.membership.findFirst.mockResolvedValue(null);
    prisma.claim.findFirst.mockResolvedValue(null);
    prisma.claim.create.mockResolvedValue({ id: 'claim-1' });
    storage.upload.mockResolvedValue(stored);
    storage.deleteObject.mockResolvedValue(undefined);

    const module = await Test.createTestingModule({
      providers: [
        ClaimsService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    service = module.get(ClaimsService);
  });

  it("lists only the caller's claims", async () => {
    prisma.claim.findMany.mockResolvedValue([]);
    await service.findMine('user-1');
    expect(prisma.claim.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { claimantId: 'user-1' } }),
    );
  });

  it.each([
    ['+961 1 234 567', true],
    ['(01) 234-567', true],
    ['03123456', true],
    ['------', false],
    ['()()()', false],
    ['+961 1', false],
  ])('contact phone %s: accepted is %s', (phone, valid) => {
    const { contactPhone } = claimCreateRequestSchema.shape;
    expect(contactPhone.safeParse(phone).success).toBe(valid);
  });

  describe('create', () => {
    it('stores the documents and saves their key, real type and name', async () => {
      await service.create('user-1', input, [file]);

      expect(prisma.claim.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            claimantId: 'user-1',
            restaurantId: 'restaurant-1',
            documents: {
              create: [
                {
                  path: 'claims/key',
                  originalName: 'سجل.pdf',
                  mimeType: 'application/pdf',
                  sizeBytes: 5,
                },
              ],
            },
          }) as unknown,
        }),
      );
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });

    it('needs at least one document', async () => {
      await expect(service.create('user-1', input, [])).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it.each([
      [
        'an unknown restaurant',
        () => prisma.restaurant.findUnique.mockResolvedValue(null),
        NotFoundException,
      ],
      [
        'a claimed restaurant',
        () =>
          prisma.restaurant.findUnique.mockResolvedValue({
            claimedAt: new Date(),
          }),
        ConflictException,
      ],
      [
        'an owner or manager',
        () => prisma.membership.findFirst.mockResolvedValue({ id: 'm-1' }),
        ForbiddenException,
      ],
      [
        'a second open claim',
        () => prisma.claim.findFirst.mockResolvedValue({ id: 'claim-0' }),
        ConflictException,
      ],
    ])('refuses %s before uploading anything', async (_name, setUp, error) => {
      setUp();
      await expect(
        service.create('user-1', input, [file]),
      ).rejects.toBeInstanceOf(error);
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it('deletes the files when the restaurant is claimed meanwhile', async () => {
      prisma.$queryRaw.mockResolvedValue([{ claimedAt: new Date() }]);

      await expect(
        service.create('user-1', input, [file]),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.claim.create).not.toHaveBeenCalled();
      expect(storage.deleteObject).toHaveBeenCalledWith('claims/key');
    });

    it('refuses someone made an admin during the upload', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ claimedAt: null }]) // The restaurant
        .mockResolvedValueOnce([{ role: 'SUPER_ADMIN', suspendedAt: null }]);

      await expect(
        service.create('user-1', input, [file]),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.claim.create).not.toHaveBeenCalled();
    });

    it('refuses a suspended claimant, and deletes the files', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ claimedAt: null }]) // The restaurant
        .mockResolvedValueOnce([{ role: 'MEMBER', suspendedAt: new Date() }]);

      await expect(
        service.create('user-1', input, [file]),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.claim.create).not.toHaveBeenCalled();
      expect(storage.deleteObject).toHaveBeenCalledWith('claims/key');
    });

    it('refuses a claimant who became an owner during the upload', async () => {
      prisma.membership.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'm-1' });

      await expect(
        service.create('user-1', input, [file]),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.claim.create).not.toHaveBeenCalled();
      expect(storage.deleteObject).toHaveBeenCalledWith('claims/key');
    });

    it('answers a conflict when a second request wins the race', async () => {
      prisma.claim.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('unique', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.create('user-1', input, [file]),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(storage.deleteObject).toHaveBeenCalledWith('claims/key');
    });

    it('keeps no file when one of them is refused', async () => {
      const refused = new BadRequestException('type');
      storage.upload.mockResolvedValueOnce(stored);
      storage.upload.mockRejectedValueOnce(refused);

      await expect(service.create('user-1', input, [file, file])).rejects.toBe(
        refused,
      );
      expect(prisma.claim.create).not.toHaveBeenCalled();
      expect(storage.deleteObject).toHaveBeenCalledTimes(1);
    });
  });

  describe('addDocuments', () => {
    // The claim as the claimant saw it, asking for more proof
    const updatedAt = new Date('2026-12-20T10:00:00.000Z');
    const seen = { updatedAt: updatedAt.toISOString() };
    const changed =
      'This claim changed since you opened it. Refresh and check again.';

    it('puts a claim that needed proof back in the queue', async () => {
      prisma.claim.findFirst.mockResolvedValue({
        status: 'NEEDS_INFO',
        updatedAt,
      });
      prisma.claim.updateMany.mockResolvedValue({ count: 1 });

      await service.addDocuments('user-1', 'claim-1', seen, [file]);

      expect(prisma.claim.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'claim-1',
          claimantId: 'user-1',
          status: 'NEEDS_INFO',
          updatedAt, // Still the request these files answer
        },
        data: { status: 'PENDING' },
      });
      expect(prisma.claim.update).toHaveBeenCalledTimes(1);
    });

    it('refuses files for a request the claimant has not seen, without uploading', async () => {
      // The admin asked again after the page loaded
      prisma.claim.findFirst.mockResolvedValue({
        status: 'NEEDS_INFO',
        updatedAt: new Date('2026-12-21T09:00:00.000Z'),
      });

      await expect(
        service.addDocuments('user-1', 'claim-1', seen, [file]),
      ).rejects.toThrow(changed);
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it('refuses the files when the admin asks again during the upload', async () => {
      prisma.claim.findFirst
        .mockResolvedValueOnce({ status: 'NEEDS_INFO', updatedAt })
        .mockResolvedValueOnce({ status: 'NEEDS_INFO' });
      prisma.claim.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.addDocuments('user-1', 'claim-1', seen, [file]),
      ).rejects.toThrow(changed);
      expect(prisma.claim.update).not.toHaveBeenCalled();
      expect(storage.deleteObject).toHaveBeenCalledWith('claims/key');
    });

    it("answers 404 for someone else's claim, without uploading", async () => {
      prisma.claim.findFirst.mockResolvedValue(null);

      await expect(
        service.addDocuments('user-2', 'claim-1', seen, [file]),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.claim.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'claim-1', claimantId: 'user-2' },
        }),
      );
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it.each(['PENDING', 'APPROVED', 'REJECTED'])(
      'refuses a %s claim',
      async (status) => {
        prisma.claim.findFirst.mockResolvedValue({ status });
        await expect(
          service.addDocuments('user-1', 'claim-1', seen, [file]),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(storage.upload).not.toHaveBeenCalled();
      },
    );

    it('deletes the files when the admin decides meanwhile', async () => {
      prisma.claim.findFirst
        .mockResolvedValueOnce({ status: 'NEEDS_INFO', updatedAt })
        .mockResolvedValueOnce({ status: 'REJECTED' });
      prisma.claim.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.addDocuments('user-1', 'claim-1', seen, [file]),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(storage.deleteObject).toHaveBeenCalledWith('claims/key');
    });
  });
});
