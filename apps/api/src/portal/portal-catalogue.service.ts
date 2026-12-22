import { BadRequestException, Injectable } from '@nestjs/common';
import type { PortalAreasResponse } from '@repo/contracts';
import { HOME_CITY } from '../catalogue/catalogue.service';
import { PrismaService } from '../database/prisma.service';

/**
 * The shared lists the portal picks from: cuisines, areas and tags. They are
 * not restaurant data (no restaurantId), so they are read through PrismaService.
 */
@Injectable()
export class PortalCatalogueService {
  constructor(private readonly prisma: PrismaService) {}

  async areas(): Promise<PortalAreasResponse> {
    const areas = await this.prisma.area.findMany({
      select: { slug: true, name: true, city: true },
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
    });
    const cities = new Map<string, { slug: string; name: string }[]>();
    for (const { city, slug, name } of areas) {
      cities.set(city, [...(cities.get(city) ?? []), { slug, name }]);
    }
    return {
      cities: [...cities]
        .map(([name, cityAreas]) => ({ name, areas: cityAreas }))
        .sort(
          (a, b) => Number(b.name === HOME_CITY) - Number(a.name === HOME_CITY),
        ),
    };
  }

  async cuisineId(slug: string): Promise<string> {
    const cuisine = await this.prisma.cuisine.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!cuisine) throw new BadRequestException('Unknown cuisine.');
    return cuisine.id;
  }

  async areaId(slug: string): Promise<string> {
    const area = await this.prisma.area.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!area) throw new BadRequestException('Unknown area.');
    return area.id;
  }

  /** The IDs of these tags, without duplicates; 400 if one doesn't exist */
  async tagIds(slugs: readonly string[]): Promise<string[]> {
    const unique = [...new Set(slugs)];
    if (unique.length === 0) return [];
    const tags = await this.prisma.tag.findMany({
      where: { slug: { in: unique } },
      select: { id: true },
    });
    if (tags.length !== unique.length) {
      throw new BadRequestException('Unknown tag.');
    }
    return tags.map((tag) => tag.id);
  }
}
