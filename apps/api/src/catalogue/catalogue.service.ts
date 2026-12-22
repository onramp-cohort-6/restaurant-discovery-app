import { Injectable } from '@nestjs/common';
import type { CatalogueOptionsResponse } from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';

// Shown last in the cuisine list, after the real cuisines
export const OTHER_CUISINE_SLUG = 'other';
// Listed first among cities: the launch city, where most listings are
export const HOME_CITY = 'Beirut';

@Injectable()
export class CatalogueService {
  constructor(private readonly prisma: PrismaService) {}

  async getOptions(): Promise<CatalogueOptionsResponse> {
    const [cuisines, areas, tags] = await Promise.all([
      this.prisma.cuisine.findMany({
        select: { slug: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.area.findMany({
        // An area with no branch would only lead to an empty search
        where: { branches: { some: { archivedAt: null } } },
        select: { slug: true, name: true, city: true },
        orderBy: [{ city: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.tag.findMany({
        select: { slug: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const cities = new Map<string, { slug: string; name: string }[]>();
    for (const { city, slug, name } of areas) {
      cities.set(city, [...(cities.get(city) ?? []), { slug, name }]);
    }

    return {
      cuisines: [
        ...cuisines.filter((cuisine) => cuisine.slug !== OTHER_CUISINE_SLUG),
        ...cuisines.filter((cuisine) => cuisine.slug === OTHER_CUISINE_SLUG),
      ],
      cities: [...cities]
        .map(([name, cityAreas]) => ({ name, areas: cityAreas }))
        .sort(
          (a, b) => Number(b.name === HOME_CITY) - Number(a.name === HOME_CITY),
        ),
      tags,
    };
  }
}
