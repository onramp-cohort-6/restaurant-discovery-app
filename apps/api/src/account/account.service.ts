import { BadRequestException, Injectable } from '@nestjs/common';
import type { AccountCuisinesResponse } from '@repo/contracts';
import { OTHER_CUISINE_SLUG } from '../catalogue/catalogue.service';
import { lockClaimant } from '../claims/lock-claimant';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  /** Replaces the user's favourite cuisines, which For You starts from */
  async updateCuisines(
    userId: string,
    cuisineSlugs: string[],
  ): Promise<AccountCuisinesResponse> {
    const cuisines = await this.prisma.cuisine.findMany({
      where: { slug: { in: cuisineSlugs, not: OTHER_CUISINE_SLUG } },
      select: { id: true },
    });
    if (cuisines.length !== cuisineSlugs.length) {
      throw new BadRequestException('Pick cuisines from the list.');
    }

    await this.prisma.$transaction(async (tx) => {
      // Two saves at once would otherwise leave both sets of picks
      await lockClaimant(tx, userId);
      await tx.userCuisine.deleteMany({ where: { userId } });
      await tx.userCuisine.createMany({
        data: cuisines.map(({ id }) => ({ userId, cuisineId: id })),
      });
    });

    return { cuisineSlugs };
  }
}
