import {
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MAX_BRANCH_PHOTOS } from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { StorageService } from '../storage/storage.service';
import { BranchPhotosService } from './branch-photos.service';
import { PortalBranchesService } from './portal-branches.service';

describe('BranchPhotosService', () => {
  let service: BranchPhotosService;
  const manager = {
    id: 'membership-2',
    restaurantId: '6c0d6a8e-5d41-4b8e-9d8c-3f2a1b0c9d8e',
    role: 'MANAGER' as const,
    branchId: '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d',
  };
  const branchId = manager.branchId;
  const db = {
    $transaction: jest.fn(),
    branch: { findUnique: jest.fn(), updateMany: jest.fn() },
    branchPhoto: {
      count: jest.fn(),
      aggregate: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  const prisma = { forTenant: jest.fn() };
  const storage = { upload: jest.fn(), deleteObject: jest.fn() };
  const branches = { get: jest.fn(), queueBranch: jest.fn() };
  const stored = {
    key: `restaurants/${manager.restaurantId}/branches/${branchId}/photos/new`,
    contentType: 'image/jpeg',
    size: 3,
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    prisma.forTenant.mockReturnValue(db);
    db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) =>
      run(db),
    );
    db.branch.findUnique.mockResolvedValue({ archivedAt: null });
    db.branch.updateMany.mockResolvedValue({ count: 1 });
    db.branchPhoto.count.mockResolvedValue(2);
    db.branchPhoto.aggregate.mockResolvedValue({
      _count: 2,
      _max: { position: 4 },
    });
    storage.upload.mockResolvedValue(stored);
    branches.get.mockResolvedValue({ id: branchId });

    const module = await Test.createTestingModule({
      providers: [
        BranchPhotosService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
        { provide: PortalBranchesService, useValue: branches },
      ],
    }).compile();
    service = module.get(BranchPhotosService);
  });

  describe('add', () => {
    it('stores the photo under the branch’s key and puts it last', async () => {
      await service.add(manager, 'user-1', branchId, Buffer.from('jpg'));
      expect(prisma.forTenant).toHaveBeenCalledWith(manager);
      expect(storage.upload).toHaveBeenCalledWith(
        {
          kind: 'branchPhoto',
          restaurantId: manager.restaurantId,
          branchId,
        },
        Buffer.from('jpg'),
      );
      expect(db.branchPhoto.create).toHaveBeenCalledWith({
        data: {
          branchId,
          restaurantId: manager.restaurantId,
          path: stored.key,
          position: 5,
          uploadedById: 'user-1',
        },
      });
      expect(branches.queueBranch).toHaveBeenCalledWith(manager, branchId);
    });

    it('refuses a photo past the limit before uploading', async () => {
      db.branchPhoto.count.mockResolvedValue(MAX_BRANCH_PHOTOS);
      await expect(
        service.add(manager, 'user-1', branchId, Buffer.from('jpg')),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it('deletes the file when the limit was reached during the upload', async () => {
      db.branchPhoto.aggregate.mockResolvedValue({
        _count: MAX_BRANCH_PHOTOS,
        _max: { position: 11 },
      });
      await expect(
        service.add(manager, 'user-1', branchId, Buffer.from('jpg')),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(storage.deleteObject).toHaveBeenCalledWith(stored.key);
      expect(branches.queueBranch).not.toHaveBeenCalled();
    });

    it('answers 409 for an archived branch, without uploading', async () => {
      db.branch.findUnique.mockResolvedValue({ archivedAt: new Date() });
      await expect(
        service.add(manager, 'user-1', branchId, Buffer.from('jpg')),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it('answers 404 for another branch, without uploading', async () => {
      db.branch.findUnique.mockResolvedValue(null);
      await expect(
        service.add(manager, 'user-1', branchId, Buffer.from('jpg')),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(storage.upload).not.toHaveBeenCalled();
    });
  });

  describe('reorder', () => {
    beforeEach(() => {
      db.branchPhoto.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    });

    it('saves each photo’s new position', async () => {
      await service.reorder(manager, branchId, ['b', 'a']);
      expect(db.branchPhoto.updateMany).toHaveBeenCalledWith({
        where: { id: 'b', branchId },
        data: { position: 0 },
      });
      expect(db.branchPhoto.updateMany).toHaveBeenCalledWith({
        where: { id: 'a', branchId },
        data: { position: 1 },
      });
    });

    it.each([
      ['a photo left out', ['a']],
      ['a photo twice', ['a', 'a']],
      ['another branch’s photo', ['a', 'z']],
    ])('refuses %s', async (_case, ids) => {
      await expect(
        service.reorder(manager, branchId, ids),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.branchPhoto.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('deletes the row, then the file after the commit', async () => {
      db.branchPhoto.findFirst.mockResolvedValue({ path: 'the/key' });
      await service.remove(manager, branchId, 'photo-1');
      expect(db.branchPhoto.deleteMany).toHaveBeenCalledWith({
        where: { id: 'photo-1', branchId },
      });
      expect(storage.deleteObject).toHaveBeenCalledWith('the/key');
      expect(storage.deleteObject.mock.invocationCallOrder[0]).toBeGreaterThan(
        db.$transaction.mock.invocationCallOrder[0]!,
      );
      expect(branches.queueBranch).toHaveBeenCalled();
    });

    it('answers 404 for a photo of another branch', async () => {
      db.branchPhoto.findFirst.mockResolvedValue(null);
      await expect(
        service.remove(manager, branchId, 'photo-x'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(storage.deleteObject).not.toHaveBeenCalled();
    });

    it('keeps the removal when deleting the file fails', async () => {
      db.branchPhoto.findFirst.mockResolvedValue({ path: 'the/key' });
      storage.deleteObject.mockRejectedValue(new Error('S3 down'));
      await expect(
        service.remove(manager, branchId, 'photo-1'),
      ).resolves.toBeDefined();
    });
  });
});
