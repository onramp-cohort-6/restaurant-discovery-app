import { Injectable, Logger } from '@nestjs/common';
import type { Membership } from '@repo/db';
import { PrismaService } from '../database/prisma.service';

/**
 * The caller's role in a restaurant: OWNER (no branch) or MANAGER (one branch).
 * It is also a TenantScope, so it can be passed straight to PrismaService.forTenant().
 */
export type TenantMembership = Pick<
  Membership,
  'id' | 'restaurantId' | 'role' | 'branchId'
>;

@Injectable()
export class MembershipService {
  private readonly logger = new Logger(MembershipService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * The user's membership, or null for a diner or an admin. A user holds at most one;
   * if the data says otherwise, they get no restaurant access until it is fixed.
   */
  async findForUser(userId: string): Promise<TenantMembership | null> {
    const memberships = await this.prisma
      .actingAs({ userId })
      .membership.findMany({
        where: { userId },
        select: { id: true, restaurantId: true, role: true, branchId: true },
        take: 2,
      });

    if (memberships.length > 1) {
      this.logger.error(
        `User ${userId} holds more than one membership: restaurant access refused`,
      );
      return null;
    }

    return memberships[0] ?? null;
  }
}
