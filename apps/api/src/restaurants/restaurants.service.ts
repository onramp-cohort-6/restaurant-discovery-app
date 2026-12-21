import { Injectable, NotFoundException } from '@nestjs/common';
import type { RestaurantDetailResponse } from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { beirutClock } from '../branches/beirut-clock';
import { openUntil } from '../branches/open-until';

@Injectable()
export class RestaurantsService {
  constructor(private readonly prisma: PrismaService) {}

  // The public restaurant page, claimed or not, with its branches by name.
  // Public tenant data, so no restaurantId scope. A restaurant whose
  // branches are all archived has nothing to show: 404.
  async findOne(
    id: string,
    now: Date = new Date(),
  ): Promise<RestaurantDetailResponse> {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        description: true,
        claimedAt: true,
        cuisine: { select: { slug: true, name: true } },
        branches: {
          where: { archivedAt: null },
          select: {
            id: true,
            name: true,
            address: true,
            avgPricePerPerson: true,
            ratingAvg: true,
            ratingCount: true,
            area: { select: { slug: true, name: true, city: true } },
            tags: {
              where: { active: true },
              select: { tag: { select: { slug: true, name: true } } },
              orderBy: { tag: { name: 'asc' } },
            },
            openingHours: {
              select: { dayOfWeek: true, opensAt: true, closesAt: true },
            },
          },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (!restaurant?.branches.length) {
      throw new NotFoundException('Restaurant not found');
    }

    const clock = beirutClock(now);
    return {
      id: restaurant.id,
      name: restaurant.name,
      description: restaurant.description,
      cuisine: restaurant.cuisine,
      claimed: restaurant.claimedAt !== null,
      branches: restaurant.branches.map(
        ({ tags, openingHours, ...branch }) => ({
          ...branch,
          tags: tags.map(({ tag }) => tag),
          openUntil: openUntil(openingHours, clock),
          hasHours: openingHours.length > 0,
        }),
      ),
    };
  }
}
