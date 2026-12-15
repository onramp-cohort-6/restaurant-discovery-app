import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { RestaurantsService } from './restaurants.service';

describe('RestaurantsService', () => {
  let service: RestaurantsService;
  const prisma = { restaurant: { findFirst: jest.fn() } };
  // Monday 13:00 in Beirut (UTC+2 in December)
  const MON_1300 = new Date('2026-12-14T11:00:00Z');

  const branch = (id: string, opensAt: number) => ({
    id,
    name: `Cedar & Thyme ${id}`,
    avgPricePerPerson: 20,
    ratingAvg: 4.2,
    ratingCount: 3,
    restaurant: {
      id: 'r1',
      name: 'Cedar & Thyme',
      cuisine: { slug: 'lebanese', name: 'Lebanese' },
    },
    area: { slug: 'hamra', name: 'Hamra', city: 'Beirut' },
    tags: [],
    openingHours: [{ dayOfWeek: 1, opensAt, closesAt: 1380 }],
  });

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RestaurantsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(RestaurantsService);
  });

  it('answers 404 for a missing restaurant', async () => {
    prisma.restaurant.findFirst.mockResolvedValue(null);
    await expect(service.findOne('r1')).rejects.toThrow(NotFoundException);
  });

  it('lists only open branches, each with its open status', async () => {
    prisma.restaurant.findFirst.mockResolvedValue({
      id: 'r1',
      name: 'Cedar & Thyme',
      description: null,
      claimedAt: new Date(),
      cuisine: { slug: 'lebanese', name: 'Lebanese' },
      branches: [branch('Achrafieh', 720), branch('Hamra', 1080)],
    });

    const result = await service.findOne('r1', MON_1300);

    const [args] = prisma.restaurant.findFirst.mock.calls[0] as [
      { select: { branches: { where: unknown } } },
    ];
    expect(args.select.branches.where).toEqual({ archivedAt: null });
    expect(result).toMatchObject({ claimed: true, description: null });
    expect(result.branches.map((b) => [b.id, b.openUntil])).toEqual([
      ['Achrafieh', 1380],
      ['Hamra', null],
    ]);
    expect(result.branches[0]).not.toHaveProperty('openingHours');
  });
});
