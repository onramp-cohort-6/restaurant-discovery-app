import { Test } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { PortalService } from '../portal/portal.service';
import { nameContains } from '../common/person-name';
import { AdminRestaurantsService } from './admin-restaurants.service';

describe('AdminRestaurantsService', () => {
  let service: AdminRestaurantsService;
  const prisma = {
    actingAs: jest.fn(),
    restaurant: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
    },
    branch: { count: jest.fn() },
  };
  const portal = { getRestaurant: jest.fn() };
  const row = {
    id: 'restaurant-1',
    name: 'Cedar',
    claimedAt: null as Date | null,
    cuisine: { name: 'Lebanese' },
    branches: [
      { archivedAt: null },
      { archivedAt: null },
      { archivedAt: new Date() },
    ],
    memberships: [] as unknown[],
    importItems: [] as unknown[],
    _count: { claims: 2 },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.actingAs.mockReturnValue(prisma);
    prisma.restaurant.findMany.mockResolvedValue([row]);
    prisma.restaurant.count.mockResolvedValue(41);
    prisma.branch.count.mockResolvedValue(60);
    const module = await Test.createTestingModule({
      providers: [
        AdminRestaurantsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PortalService, useValue: portal },
      ],
    }).compile();
    service = module.get(AdminRestaurantsService);
  });

  it('reads as the admin, or every owner would be hidden', async () => {
    await service.findAll('admin-1', { page: 1 });
    expect(prisma.actingAs).toHaveBeenCalledWith({ userId: 'admin-1' });
  });

  it('lists an unclaimed restaurant with its live branches and open claims', async () => {
    expect(await service.findAll('admin-1', { page: 1 })).toEqual({
      items: [
        {
          id: 'restaurant-1',
          name: 'Cedar',
          cuisine: 'Lebanese',
          claimedAt: null,
          branchCount: 2,
          archivedBranchCount: 1,
          owner: null,
          openClaims: 2,
          lastImport: null,
        },
      ],
      total: 41,
      branchTotal: 60,
      page: 1,
      pageSize: 20,
    });
  });

  it('shows the owner, and an import that skipped the claimed listing', async () => {
    const at = new Date();
    prisma.restaurant.findMany.mockResolvedValue([
      {
        ...row,
        claimedAt: at,
        memberships: [
          {
            user: {
              firstName: 'Rami',
              lastName: 'Aoun',
              email: 'r@example.com',
              suspendedAt: at,
            },
          },
        ],
        importItems: [{ action: 'SKIPPED_CLAIMED', createdAt: at }],
      },
    ]);
    const { items } = await service.findAll('admin-1', { page: 1 });
    expect(items[0]).toMatchObject({
      owner: { name: 'Rami Aoun', email: 'r@example.com', suspended: true },
      lastImport: { at, skippedAsClaimed: true },
    });
  });

  it.each([
    [true, { not: null }],
    [false, null],
  ])('filters on claimed = %s', async (claimed, claimedAt) => {
    await service.findAll('admin-1', { claimed, page: 2 });
    expect(prisma.restaurant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { claimedAt }, skip: 20, take: 20 }),
    );
    expect(prisma.branch.count).toHaveBeenCalledWith({
      where: { archivedAt: null, restaurant: { claimedAt } },
    });
  });

  it('searches the restaurant, its branches and its owner, literally', async () => {
    await service.findAll('admin-1', { q: '100%', page: 1 });
    const text = { contains: '100\\%', mode: 'insensitive' };
    expect(prisma.restaurant.count).toHaveBeenCalledWith({
      where: {
        OR: [
          { name: text },
          { branches: { some: { name: text } } },
          {
            memberships: {
              some: {
                role: 'OWNER',
                user: { OR: [nameContains('100%'), { email: text }] },
              },
            },
          },
        ],
      },
    });
  });

  it('never reads the owners’ insights', async () => {
    await service.findAll('admin-1', { page: 1 });
    const [[query]] = prisma.restaurant.findMany.mock.calls as [
      [{ select: object }],
    ];
    for (const relation of [
      'branchInsights',
      'reviewMentions',
      'reviewEmbeddings',
    ]) {
      expect(query.select).not.toHaveProperty(relation);
    }
  });

  describe('findOne', () => {
    const item = { id: 'item-1' };
    it.each([
      ['an imported, unclaimed listing', null, [item], true],
      ['a claimed listing, which imports skip', new Date(), [item], false],
      ['a listing that was never imported', null, [], false],
    ])(
      'says whether an import would undo edits: %s',
      async (_name, claimedAt, importItems, overwrittenByImport) => {
        portal.getRestaurant.mockResolvedValue({ id: 'restaurant-1' });
        prisma.restaurant.findUnique.mockResolvedValue({
          claimedAt,
          importItems,
        });
        expect(await service.findOne('admin-1', 'restaurant-1')).toEqual({
          id: 'restaurant-1',
          claimed: claimedAt !== null,
          overwrittenByImport,
        });
        expect(portal.getRestaurant).toHaveBeenCalledWith({
          restaurantId: 'restaurant-1',
          branchId: null,
          role: 'ADMIN',
          adminId: 'admin-1',
        });
      },
    );
  });
});
