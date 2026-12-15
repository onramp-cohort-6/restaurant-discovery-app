import { Injectable, NotFoundException } from '@nestjs/common';
import type { RestaurantResponse } from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { beirutClock } from '../branches/beirut-clock';
import {
  branchCardSelect,
  openingHoursSelect,
  toBranchCard,
} from '../branches/branch-card';
import { openUntil } from '../branches/opening-hours';

@Injectable()
export class RestaurantsService {
  constructor(private readonly prisma: PrismaService) {}

  // The public restaurant page: the listing and its open branches. Public
  // tenant data, so not scoped to the caller's restaurant.
  async findOne(
    id: string,
    now: Date = new Date(),
  ): Promise<RestaurantResponse> {
    const restaurant = await this.prisma.restaurant.findFirst({
      where: { id },
      select: {
        id: true,
        name: true,
        description: true,
        claimedAt: true,
        cuisine: { select: { slug: true, name: true } },
        branches: {
          where: { archivedAt: null },
          select: { ...branchCardSelect, openingHours: openingHoursSelect },
          orderBy: { name: 'asc' },
        },
      },
    });
    if (!restaurant) {
      throw new NotFoundException('Restaurant not found');
    }

    const clock = beirutClock(now);
    return {
      id: restaurant.id,
      name: restaurant.name,
      description: restaurant.description,
      cuisine: restaurant.cuisine,
      claimed: restaurant.claimedAt !== null,
      branches: restaurant.branches.map(({ openingHours, ...branch }) =>
        toBranchCard(branch, openUntil(openingHours, clock)),
      ),
    };
  }
}
