import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { CatalogueService } from './catalogue.service';

describe('CatalogueService', () => {
  let service: CatalogueService;
  const prisma = {
    cuisine: { findMany: jest.fn() },
    area: { findMany: jest.fn() },
    tag: { findMany: jest.fn() },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CatalogueService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(CatalogueService);
  });

  it('puts "Other" last, Beirut first, and groups areas by city', async () => {
    // As Prisma returns them: sorted by name, and areas by city then name
    prisma.cuisine.findMany.mockResolvedValue([
      { slug: 'italian', name: 'Italian' },
      { slug: 'other', name: 'Other' },
      { slug: 'thai', name: 'Thai' },
    ]);
    prisma.area.findMany.mockResolvedValue([
      { slug: 'batroun', name: 'Batroun', city: 'Batroun' },
      { slug: 'gemmayzeh', name: 'Gemmayzeh', city: 'Beirut' },
      { slug: 'hamra', name: 'Hamra', city: 'Beirut' },
      { slug: 'byblos', name: 'Byblos', city: 'Byblos' },
    ]);
    prisma.tag.findMany.mockResolvedValue([{ slug: 'quiet', name: 'Quiet' }]);

    const options = await service.getOptions();

    expect(options.cuisines.map((cuisine) => cuisine.slug)).toEqual([
      'italian',
      'thai',
      'other',
    ]);
    expect(options.cities).toEqual([
      {
        name: 'Beirut',
        areas: [
          { slug: 'gemmayzeh', name: 'Gemmayzeh' },
          { slug: 'hamra', name: 'Hamra' },
        ],
      },
      { name: 'Batroun', areas: [{ slug: 'batroun', name: 'Batroun' }] },
      { name: 'Byblos', areas: [{ slug: 'byblos', name: 'Byblos' }] },
    ]);
    expect(options.tags).toEqual([{ slug: 'quiet', name: 'Quiet' }]);
  });

  it('asks only for areas with a branch diners can see', async () => {
    prisma.cuisine.findMany.mockResolvedValue([]);
    prisma.area.findMany.mockResolvedValue([]);
    prisma.tag.findMany.mockResolvedValue([]);

    await service.getOptions();

    expect(prisma.area.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { branches: { some: { archivedAt: null } } },
      }),
    );
  });
});
