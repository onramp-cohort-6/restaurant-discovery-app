import {
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { StorageService } from '../storage/storage.service';
import { NO_LONGER_ADMIN } from '../claims/lock-claimant';
import { adminScope } from './editor-scope';
import { PortalCatalogueService } from './portal-catalogue.service';
import {
  BRANCH_HAS_MANAGER,
  BRANCH_HAS_MANAGER_ADMIN,
  LAST_BRANCH,
  PortalBranchesService,
  BRANCH_CHANGED,
} from './portal-branches.service';
import { branchVersion } from './branch-version';

describe('PortalBranchesService', () => {
  let service: PortalBranchesService;
  const owner = {
    id: 'membership-1',
    restaurantId: 'restaurant-1',
    role: 'OWNER' as const,
    branchId: null,
  };
  const manager = {
    id: 'membership-2',
    restaurantId: 'restaurant-1',
    role: 'MANAGER' as const,
    branchId: 'branch-1',
  };
  const db = {
    $transaction: jest.fn(),
    branch: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    membership: { findMany: jest.fn() },
    openingHours: { deleteMany: jest.fn(), createMany: jest.fn() },
    branchTag: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      createMany: jest.fn(),
    },
  };
  // PrismaService itself: the archive transaction and the shared lists
  const prisma = {
    forTenant: jest.fn(),
    actingAs: jest.fn(),
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    branch: { findFirst: jest.fn(), count: jest.fn(), updateMany: jest.fn() },
    area: { findUnique: jest.fn() },
    tag: { findMany: jest.fn() },
  };
  const storage = { getDownloadUrl: jest.fn() };
  const embeddings = { queueBranch: jest.fn() };

  const editorRow = {
    id: 'branch-1',
    name: 'Hamra',
    address: null,
    phone: null,
    mapUrl: null,
    avgPricePerPerson: 20,
    ratingAvg: 4.5,
    ratingCount: 3,
    archivedAt: null,
    area: { slug: 'hamra', name: 'Hamra', city: 'Beirut' },
    openingHours: [],
    tags: [{ source: 'IMPORT', tag: { slug: 'wifi', name: 'Wi-Fi' } }],
    photos: [{ id: 'photo-1', path: 'restaurants/r/branches/b/photos/p' }],
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    prisma.forTenant.mockReturnValue(db);
    db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) =>
      run(db),
    );
    prisma.actingAs.mockReturnValue(prisma);
    prisma.$transaction.mockImplementation(
      (run: (tx: typeof prisma) => unknown) => run(prisma),
    );
    db.branch.updateMany.mockResolvedValue({ count: 1 });
    db.branch.findUnique.mockResolvedValue(editorRow);
    db.branchTag.findMany.mockResolvedValue([]);
    storage.getDownloadUrl.mockResolvedValue('https://files/photo');
    prisma.area.findUnique.mockResolvedValue({ id: 'area-1' });

    const module = await Test.createTestingModule({
      providers: [
        PortalBranchesService,
        PortalCatalogueService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
        { provide: EmbeddingsService, useValue: embeddings },
      ],
    }).compile();
    service = module.get(PortalBranchesService);
  });

  describe('get', () => {
    it('reads through the caller’s tenant client, so a manager reaches only their branch', async () => {
      await service.get(manager, 'branch-1');
      expect(prisma.forTenant).toHaveBeenCalledWith(manager);
    });

    it('answers 404 for a branch outside the caller’s reach', async () => {
      db.branch.findUnique.mockResolvedValue(null);
      await expect(service.get(manager, 'branch-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('gives each photo a presigned link and each tag its source', async () => {
      const branch = await service.get(owner, 'branch-1');
      expect(branch.photos).toEqual([
        { id: 'photo-1', url: 'https://files/photo' },
      ]);
      expect(branch.tags).toEqual([
        { slug: 'wifi', name: 'Wi-Fi', source: 'IMPORT' },
      ]);
      expect(branch.archived).toBe(false);
    });
  });

  describe('list', () => {
    it('lists each branch with its managers and cover', async () => {
      db.branch.findMany.mockResolvedValue([
        {
          ...editorRow,
          photos: [{ path: 'cover' }],
        },
        {
          ...editorRow,
          id: 'branch-2',
          archivedAt: new Date(),
          photos: [],
        },
      ]);
      db.membership.findMany.mockResolvedValue([
        {
          branchId: 'branch-1',
          user: { firstName: 'Lina', lastName: 'Fares' },
        },
      ]);
      const { items } = await service.list(owner);
      expect(items.map((item) => [item.id, item.archived])).toEqual([
        ['branch-1', false],
        ['branch-2', true],
      ]);
      expect(items[0]?.managers).toEqual([{ name: 'Lina Fares' }]);
      expect(items[0]?.coverUrl).toBe('https://files/photo');
      expect(items[1]?.managers).toEqual([]);
      expect(items[1]?.coverUrl).toBeNull();
    });
  });

  // What the branch form sends
  const save = {
    name: 'Hamra',
    areaSlug: 'hamra',
    address: null,
    phone: '01 234 567',
    mapUrl: null,
    avgPricePerPerson: 20,
    openingHours: [] as {
      dayOfWeek: number;
      opensAt: number;
      closesAt: number;
    }[],
    tagSlugs: [] as string[],
  };

  describe('create', () => {
    it('creates the branch in the owner’s restaurant and queues it', async () => {
      db.branch.create.mockResolvedValue({ id: 'branch-9' });
      await service.create(owner, { ...save, name: 'Cedar & Thyme Jounieh' });
      expect(db.branch.create).toHaveBeenCalledWith({
        data: {
          name: 'Cedar & Thyme Jounieh',
          address: null,
          phone: '01 234 567',
          mapUrl: null,
          avgPricePerPerson: 20,
          areaId: 'area-1',
          restaurantId: 'restaurant-1',
        },
        select: { id: true },
      });
      expect(embeddings.queueBranch).toHaveBeenCalledWith(
        'branch-9',
        'restaurant-1',
      );
    });

    it('saves its hours and tags in the same transaction', async () => {
      db.branch.create.mockResolvedValue({ id: 'branch-9' });
      prisma.tag.findMany.mockResolvedValue([{ id: 'tag-quiet' }]);
      await service.create(owner, {
        ...save,
        openingHours: [{ dayOfWeek: 1, opensAt: 720, closesAt: 1320 }],
        tagSlugs: ['quiet'],
      });
      expect(db.$transaction).toHaveBeenCalledTimes(1);
      expect(db.openingHours.createMany).toHaveBeenCalledWith({
        data: [
          {
            dayOfWeek: 1,
            opensAt: 720,
            closesAt: 1320,
            branchId: 'branch-9',
            restaurantId: 'restaurant-1',
          },
        ],
      });
      expect(db.branchTag.createMany).toHaveBeenCalledWith({
        data: [
          {
            branchId: 'branch-9',
            restaurantId: 'restaurant-1',
            tagId: 'tag-quiet',
            source: 'OWNER',
          },
        ],
      });
    });

    it('answers 400 for an unknown area', async () => {
      prisma.area.findUnique.mockResolvedValue(null);
      await expect(
        service.create(owner, { ...save, areaSlug: 'atlantis' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.branch.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    // The form, with the version of the branch as the editor loaded it
    const edit = { ...save, version: branchVersion(editorRow) };

    it('refuses a save made against an older version, before changing anything', async () => {
      await expect(
        service.update(owner, 'branch-1', { ...edit, version: 'older' }),
      ).rejects.toThrow(BRANCH_CHANGED);
      expect(db.branch.update).not.toHaveBeenCalled();
      expect(db.openingHours.deleteMany).not.toHaveBeenCalled();
      expect(embeddings.queueBranch).not.toHaveBeenCalled();
    });

    it('reads the version after locking the branch', async () => {
      await service.update(owner, 'branch-1', edit);
      expect(db.branch.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        db.branch.findUnique.mock.invocationCallOrder[0]!,
      );
    });

    it('locks the branch first, then saves the details', async () => {
      await service.update(manager, 'branch-1', edit);
      expect(db.branch.updateMany).toHaveBeenCalledWith({
        where: { id: 'branch-1', archivedAt: null },
        data: { updatedAt: expect.any(Date) as Date },
      });
      expect(db.branch.update).toHaveBeenCalledWith({
        where: { id: 'branch-1' },
        data: {
          name: 'Hamra',
          address: null,
          phone: '01 234 567',
          mapUrl: null,
          avgPricePerPerson: 20,
          areaId: 'area-1',
        },
      });
      expect(db.branch.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        db.branch.update.mock.invocationCallOrder[0]!,
      );
    });

    it('queues the branch after the commit', async () => {
      await service.update(manager, 'branch-1', edit);
      expect(embeddings.queueBranch).toHaveBeenCalledWith(
        'branch-1',
        'restaurant-1',
      );
      expect(
        embeddings.queueBranch.mock.invocationCallOrder[0],
      ).toBeGreaterThan(db.$transaction.mock.invocationCallOrder[0]!);
    });

    it('keeps the saved change when queuing fails', async () => {
      embeddings.queueBranch.mockRejectedValue(new Error('Redis down'));
      await expect(
        service.update(manager, 'branch-1', edit),
      ).resolves.toBeDefined();
    });

    it('answers 409 for an archived branch', async () => {
      db.branch.updateMany.mockResolvedValue({ count: 0 });
      db.branch.findUnique.mockResolvedValue({ id: 'branch-1' });
      await expect(
        service.update(owner, 'branch-1', edit),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(db.branch.update).not.toHaveBeenCalled();
      expect(embeddings.queueBranch).not.toHaveBeenCalled();
    });

    it('answers 404 for a branch outside the caller’s reach', async () => {
      db.branch.updateMany.mockResolvedValue({ count: 0 });
      db.branch.findUnique.mockResolvedValue(null);
      await expect(
        service.update(manager, 'branch-2', edit),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('replaces the whole week of hours', async () => {
      const openingHours = [
        { dayOfWeek: 5, opensAt: 1200, closesAt: 1560 },
        { dayOfWeek: 6, opensAt: 720, closesAt: 1380 },
      ];
      await service.update(owner, 'branch-1', { ...edit, openingHours });
      expect(db.openingHours.deleteMany).toHaveBeenCalledWith({
        where: { branchId: 'branch-1' },
      });
      expect(db.openingHours.createMany).toHaveBeenCalledWith({
        data: openingHours.map((period) => ({
          ...period,
          branchId: 'branch-1',
          restaurantId: 'restaurant-1',
        })),
      });
    });

    it('closes every day for an empty week', async () => {
      await service.update(owner, 'branch-1', edit);
      expect(db.openingHours.deleteMany).toHaveBeenCalled();
      expect(db.openingHours.createMany).not.toHaveBeenCalled();
    });

    it('turns removed tags off, back on, and adds new ones as OWNER', async () => {
      prisma.tag.findMany.mockResolvedValue([
        { id: 'tag-quiet' },
        { id: 'tag-terrace' },
      ]);
      db.branchTag.findMany.mockResolvedValue([
        { id: 'row-wifi', tagId: 'tag-wifi', active: true },
        { id: 'row-quiet', tagId: 'tag-quiet', active: false },
      ]);
      await service.update(owner, 'branch-1', {
        ...edit,
        tagSlugs: ['quiet', 'terrace'],
      });
      expect(db.branchTag.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['row-wifi'] } },
        data: { active: false },
      });
      expect(db.branchTag.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['row-quiet'] } },
        data: { active: true, source: 'OWNER' },
      });
      expect(db.branchTag.createMany).toHaveBeenCalledWith({
        data: [
          {
            branchId: 'branch-1',
            restaurantId: 'restaurant-1',
            tagId: 'tag-terrace',
            source: 'OWNER',
          },
        ],
      });
    });

    it('gives the tags an admin adds or picks again source ADMIN', async () => {
      prisma.tag.findMany.mockResolvedValue([
        { id: 'tag-quiet' },
        { id: 'tag-terrace' },
      ]);
      db.branchTag.findMany.mockResolvedValue([
        { id: 'row-quiet', tagId: 'tag-quiet', active: false },
      ]);
      const scope = adminScope('admin-1', 'restaurant-1');
      await service.update(scope, 'branch-1', {
        ...edit,
        tagSlugs: ['quiet', 'terrace'],
      });
      expect(prisma.forTenant).toHaveBeenCalledWith(scope);
      expect(db.branchTag.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['row-quiet'] } },
        data: { active: true, source: 'ADMIN' },
      });
      expect(db.branchTag.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({ tagId: 'tag-terrace', source: 'ADMIN' }),
        ],
      });
    });

    it('answers 400 for an unknown tag', async () => {
      prisma.tag.findMany.mockResolvedValue([{ id: 'tag-quiet' }]);
      await expect(
        service.update(owner, 'branch-1', {
          ...edit,
          tagSlugs: ['quiet', 'moon'],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('answers 409 when a tag was added meanwhile', async () => {
      prisma.tag.findMany.mockResolvedValue([{ id: 'tag-quiet' }]);
      db.branchTag.createMany.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('unique', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      await expect(
        service.update(owner, 'branch-1', { ...edit, tagSlugs: ['quiet'] }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('archive', () => {
    beforeEach(() => {
      prisma.branch.findFirst.mockResolvedValue({
        archivedAt: null,
        _count: { managers: 0 },
      });
      prisma.branch.count.mockResolvedValue(2);
      prisma.branch.updateMany.mockResolvedValue({ count: 1 });
      // The locked restaurant, then an admin's locked account
      prisma.$queryRaw.mockResolvedValue([
        { role: 'SUPER_ADMIN', suspendedAt: null },
      ]);
    });

    it('locks the restaurant, archives within it and queues the branch', async () => {
      await service.archive(owner, 'branch-1');
      // NO KEY UPDATE, so a branch save's foreign-key check can't deadlock it
      const [sql, restaurantId] = prisma.$queryRaw.mock.calls[0] as [
        TemplateStringsArray,
        string,
      ];
      expect(sql.join('?')).toMatch(
        /FROM "Restaurant" WHERE "id" = \? FOR NO KEY UPDATE/,
      );
      expect(restaurantId).toBe('restaurant-1');
      expect(prisma.branch.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'branch-1', restaurantId: 'restaurant-1' },
        }),
      );
      expect(prisma.branch.updateMany).toHaveBeenCalledWith({
        where: { id: 'branch-1', restaurantId: 'restaurant-1' },
        data: { archivedAt: expect.any(Date) as Date },
      });
      expect(embeddings.queueBranch).toHaveBeenCalledWith(
        'branch-1',
        'restaurant-1',
      );
    });

    // Row-level security would hide the branch's manager otherwise
    it('acts for the restaurant, or for the admin who archives', async () => {
      await service.archive(owner, 'branch-1');
      expect(prisma.actingAs).toHaveBeenLastCalledWith({
        restaurantId: 'restaurant-1',
      });
      await service.archive(adminScope('admin-1', 'restaurant-1'), 'branch-1');
      expect(prisma.actingAs).toHaveBeenLastCalledWith({ userId: 'admin-1' });
    });

    it('answers 404 for another restaurant’s branch', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);
      await expect(service.archive(owner, 'branch-x')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('refuses the last open branch', async () => {
      prisma.branch.count.mockResolvedValue(1);
      await expect(service.archive(owner, 'branch-1')).rejects.toThrow(
        LAST_BRANCH,
      );
      expect(prisma.branch.updateMany).not.toHaveBeenCalled();
    });

    it('refuses a branch with a manager', async () => {
      prisma.branch.findFirst.mockResolvedValue({
        archivedAt: null,
        _count: { managers: 1 },
      });
      await expect(service.archive(owner, 'branch-1')).rejects.toThrow(
        BRANCH_HAS_MANAGER,
      );
      expect(prisma.branch.updateMany).not.toHaveBeenCalled();
    });

    it('tells an admin that the owner has to move the manager', async () => {
      prisma.branch.findFirst.mockResolvedValue({
        archivedAt: null,
        _count: { managers: 1 },
      });
      await expect(
        service.archive(adminScope('admin-1', 'restaurant-1'), 'branch-1'),
      ).rejects.toThrow(BRANCH_HAS_MANAGER_ADMIN);
      expect(prisma.branch.updateMany).not.toHaveBeenCalled();
    });

    it.each([
      ['suspended', { role: 'SUPER_ADMIN', suspendedAt: new Date() }],
      ['demoted', { role: 'MEMBER', suspendedAt: null }],
    ])('refuses an admin %s meanwhile', async (_name, account) => {
      prisma.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([account]);
      await expect(
        service.archive(adminScope('admin-1', 'restaurant-1'), 'branch-1'),
      ).rejects.toThrow(NO_LONGER_ADMIN);
      expect(prisma.branch.updateMany).not.toHaveBeenCalled();
    });

    it('leaves an archived branch as it is', async () => {
      prisma.branch.findFirst.mockResolvedValue({
        archivedAt: new Date(),
        _count: { managers: 0 },
      });
      await service.archive(owner, 'branch-1');
      expect(prisma.branch.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('restore', () => {
    it('restores an archived branch and queues it', async () => {
      await service.restore(owner, 'branch-1');
      expect(db.branch.updateMany).toHaveBeenCalledWith({
        where: { id: 'branch-1', archivedAt: { not: null } },
        data: { archivedAt: null },
      });
      expect(embeddings.queueBranch).toHaveBeenCalled();
    });

    it('answers 404 for a branch outside the owner’s restaurant', async () => {
      db.branch.updateMany.mockResolvedValue({ count: 0 });
      db.branch.findUnique.mockResolvedValue(null);
      await expect(service.restore(owner, 'branch-x')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(embeddings.queueBranch).not.toHaveBeenCalled();
    });
  });
});
