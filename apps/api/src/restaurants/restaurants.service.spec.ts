import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { RestaurantsService } from './restaurants.service';

describe('RestaurantsService', () => {
  let service: RestaurantsService;
  const prisma = { restaurant: { findUnique: jest.fn() } };

  // Sunday 20 Dec 2026, 13:20 in Beirut (UTC+2)
  const sundayLunch = new Date('2026-12-20T11:20:00Z');

  const location = (id: string, dayOfWeek: number) => ({
    id,
    name: `Trattoria Sole ${id}`,
    address: 'Gouraud Street',
    avgPricePerPerson: 25,
    ratingAvg: 4.5,
    ratingCount: 6,
    area: { slug: 'gemmayzeh', name: 'Gemmayzeh', city: 'Beirut' },
    tags: [{ tag: { slug: 'quiet', name: 'Quiet' } }],
    openingHours: [{ dayOfWeek, opensAt: 720, closesAt: 930 }],
  });

  const restaurant = {
    id: 'r1',
    name: 'Trattoria Sole',
    description: 'Fresh pasta',
    claimedAt: null,
    cuisine: { slug: 'italian', name: 'Italian' },
    branches: [location('b1', 0), location('b2', 1)],
  };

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

  it('returns the restaurant with its locations and open-now', async () => {
    prisma.restaurant.findUnique.mockResolvedValue(restaurant);

    const result = await service.findOne('r1', sundayLunch);

    expect(result).toMatchObject({
      id: 'r1',
      name: 'Trattoria Sole',
      claimed: false,
      cuisine: { slug: 'italian' },
    });
    expect(result.branches).toEqual([
      expect.objectContaining({
        id: 'b1',
        address: 'Gouraud Street',
        tags: [{ slug: 'quiet', name: 'Quiet' }],
        openUntil: 930,
        hasHours: true,
      }),
      expect.objectContaining({ id: 'b2', openUntil: null, hasHours: true }),
    ]);
    expect(result.branches[0]).not.toHaveProperty('openingHours');
  });

  // An imported listing has no hours: not "closed now", just unknown
  it('says when a branch has no opening hours', async () => {
    prisma.restaurant.findUnique.mockResolvedValue({
      ...restaurant,
      branches: [{ ...location('b1', 0), openingHours: [] }],
    });

    const result = await service.findOne('r1', sundayLunch);

    expect(result.branches[0]).toMatchObject({
      openUntil: null,
      hasHours: false,
    });
  });

  it('loads only branches that are not archived', async () => {
    prisma.restaurant.findUnique.mockResolvedValue(restaurant);

    await service.findOne('r1', sundayLunch);

    const [args] = prisma.restaurant.findUnique.mock.calls[0] as [
      Prisma.RestaurantFindUniqueArgs,
    ];
    expect(args.select?.branches).toMatchObject({
      where: { archivedAt: null },
    });
  });

  it('answers 404 for an unknown restaurant', async () => {
    prisma.restaurant.findUnique.mockResolvedValue(null);

    await expect(service.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('answers 404 when every branch is archived', async () => {
    prisma.restaurant.findUnique.mockResolvedValue({
      ...restaurant,
      branches: [],
    });

    await expect(service.findOne('r1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
