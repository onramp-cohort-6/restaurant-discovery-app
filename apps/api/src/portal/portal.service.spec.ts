import { BadRequestException, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { StorageService } from '../storage/storage.service';
import { PortalCatalogueService } from './portal-catalogue.service';
import { PortalService } from './portal.service';

describe('PortalService', () => {
  let service: PortalService;
  const owner = {
    id: 'membership-1',
    restaurantId: 'restaurant-1',
    role: 'OWNER' as const,
    branchId: null,
  };
  const db = {
    $transaction: jest.fn(),
    restaurant: { findUnique: jest.fn(), update: jest.fn() },
    branch: { count: jest.fn(), findUnique: jest.fn() },
    review: { count: jest.fn() },
  };
  // The logo transaction locks the row on PrismaService, not the tenant client
  const lockTx = { $queryRaw: jest.fn(), restaurant: db.restaurant };
  const prisma = {
    forTenant: jest.fn(() => db),
    $transaction: jest.fn(),
    cuisine: { findUnique: jest.fn() },
  };
  const storage = {
    upload: jest.fn(),
    deleteObject: jest.fn(),
    getDownloadUrl: jest.fn(),
  };
  const embeddings = { queueRestaurant: jest.fn() };

  const current = {
    id: 'restaurant-1',
    name: 'Cedar & Thyme',
    description: 'Lebanese',
    cuisineId: 'cuisine-lebanese',
    logoPath: 'restaurants/restaurant-1/logo/old',
    cuisine: { slug: 'lebanese', name: 'Lebanese' },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    prisma.forTenant.mockReturnValue(db);
    db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) =>
      run(db),
    );
    prisma.$transaction.mockImplementation(
      (run: (tx: typeof lockTx) => unknown) => run(lockTx),
    );
    lockTx.$queryRaw.mockResolvedValue([{ logoPath: current.logoPath }]);
    db.restaurant.findUnique.mockResolvedValue(current);
    db.branch.count.mockResolvedValue(2);
    db.review.count.mockResolvedValue(3);
    storage.getDownloadUrl.mockResolvedValue('https://files/logo');
    storage.upload.mockResolvedValue({
      key: 'restaurants/restaurant-1/logo/new',
      contentType: 'image/png',
      size: 4,
    });
    prisma.cuisine.findUnique.mockResolvedValue({ id: 'cuisine-italian' });

    const module = await Test.createTestingModule({
      providers: [
        PortalService,
        PortalCatalogueService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
        { provide: EmbeddingsService, useValue: embeddings },
      ],
    }).compile();
    service = module.get(PortalService);
  });

  it('reads through the caller’s tenant client', async () => {
    await service.getRestaurant(owner);
    expect(prisma.forTenant).toHaveBeenCalledWith(owner);
  });

  describe('getContext', () => {
    it('gives a manager their branch', async () => {
      const manager = { ...owner, role: 'MANAGER' as const, branchId: 'b-1' };
      db.branch.findUnique.mockResolvedValue({ id: 'b-1', name: 'Hamra' });
      db.branch.count.mockResolvedValue(1);
      await expect(service.getContext(manager)).resolves.toEqual({
        role: 'MANAGER',
        restaurant: {
          id: 'restaurant-1',
          name: 'Cedar & Thyme',
          logoUrl: 'https://files/logo',
          branchCount: 1,
        },
        branch: { id: 'b-1', name: 'Hamra' },
        needsReplyCount: 3,
      });
      expect(prisma.forTenant).toHaveBeenCalledWith(manager);
    });

    it('gives an owner no branch', async () => {
      const context = await service.getContext(owner);
      expect(context.branch).toBeNull();
      expect(db.branch.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('updateRestaurant', () => {
    it('saves a new name and queues every branch', async () => {
      await service.updateRestaurant(owner, { name: 'Cedar' });
      expect(db.restaurant.update).toHaveBeenCalledWith({
        where: { id: 'restaurant-1' },
        data: { name: 'Cedar' },
      });
      expect(embeddings.queueRestaurant).toHaveBeenCalledWith('restaurant-1');
    });

    it('saves a new cuisine by its slug', async () => {
      await service.updateRestaurant(owner, { cuisineSlug: 'italian' });
      expect(db.restaurant.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { cuisineId: 'cuisine-italian' } }),
      );
      expect(embeddings.queueRestaurant).toHaveBeenCalled();
    });

    it('saves and queues nothing when nothing changed', async () => {
      prisma.cuisine.findUnique.mockResolvedValue({ id: 'cuisine-lebanese' });
      await service.updateRestaurant(owner, {
        name: 'Cedar & Thyme',
        description: 'Lebanese',
        cuisineSlug: 'lebanese',
      });
      expect(db.restaurant.update).not.toHaveBeenCalled();
      expect(embeddings.queueRestaurant).not.toHaveBeenCalled();
    });

    it('clears the description', async () => {
      await service.updateRestaurant(owner, { description: null });
      expect(db.restaurant.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { description: null } }),
      );
    });

    it('answers 400 for an unknown cuisine', async () => {
      prisma.cuisine.findUnique.mockResolvedValue(null);
      await expect(
        service.updateRestaurant(owner, { cuisineSlug: 'martian' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.restaurant.update).not.toHaveBeenCalled();
    });

    it('keeps the saved change when queuing fails', async () => {
      embeddings.queueRestaurant.mockRejectedValue(new Error('Redis down'));
      await expect(
        service.updateRestaurant(owner, { name: 'Cedar' }),
      ).resolves.toBeDefined();
    });
  });

  describe('logo', () => {
    it('stores the logo under the restaurant’s key and deletes the old file', async () => {
      await service.uploadLogo(owner, Buffer.from('png'));
      expect(storage.upload).toHaveBeenCalledWith(
        { kind: 'restaurantLogo', restaurantId: 'restaurant-1' },
        Buffer.from('png'),
      );
      expect(db.restaurant.update).toHaveBeenCalledWith({
        where: { id: 'restaurant-1' },
        data: { logoPath: 'restaurants/restaurant-1/logo/new' },
      });
      expect(storage.deleteObject).toHaveBeenCalledWith(
        'restaurants/restaurant-1/logo/old',
      );
    });

    it('deletes the new file when saving it fails', async () => {
      db.restaurant.update.mockRejectedValue(new Error('db down'));
      await expect(
        service.uploadLogo(owner, Buffer.from('png')),
      ).rejects.toThrow('db down');
      expect(storage.deleteObject).toHaveBeenCalledWith(
        'restaurants/restaurant-1/logo/new',
      );
    });

    it('locks the restaurant row before reading the old logo', async () => {
      await service.uploadLogo(owner, Buffer.from('png'));
      const [sql, restaurantId] = lockTx.$queryRaw.mock.calls[0] as [
        TemplateStringsArray,
        string,
      ];
      expect(sql.join('?')).toMatch(
        /FROM "Restaurant" WHERE "id" = \? FOR NO KEY UPDATE/,
      );
      expect(restaurantId).toBe('restaurant-1');
      const [locked] = lockTx.$queryRaw.mock.invocationCallOrder;
      const [updated] = db.restaurant.update.mock.invocationCallOrder;
      expect(locked).toBeLessThan(updated ?? 0);
    });

    it('removes the logo and its file', async () => {
      await service.removeLogo(owner);
      expect(db.restaurant.update).toHaveBeenCalledWith({
        where: { id: 'restaurant-1' },
        data: { logoPath: null },
      });
      expect(storage.deleteObject).toHaveBeenCalledWith(
        'restaurants/restaurant-1/logo/old',
      );
    });

    it('doesn’t queue embeddings for a logo: it isn’t in the search text', async () => {
      await service.uploadLogo(owner, Buffer.from('png'));
      expect(embeddings.queueRestaurant).not.toHaveBeenCalled();
    });
  });
});
