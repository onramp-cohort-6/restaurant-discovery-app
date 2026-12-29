import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@repo/db';
import {
  ADMIN_RESTAURANTS_PAGE_SIZE,
  type AdminRestaurantListItem,
  type AdminRestaurantListQuery,
  type AdminRestaurantListResponse,
  type AdminRestaurantResponse,
} from '@repo/contracts';
import {
  fullName,
  nameContains,
  personNameSelect,
} from '../common/person-name';
import { escapeLike } from '../branches/branch-search.query';
import { OPEN_CLAIM_STATUSES } from '../claims/claims.constants';
import { PrismaService } from '../database/prisma.service';
import { adminScope } from '../portal/editor-scope';
import { PortalService } from '../portal/portal.service';

// Never select reviewMentions, reviewEmbeddings or branchInsights here: admins
// don't see the owners' insights
const listSelect = {
  id: true,
  name: true,
  claimedAt: true,
  cuisine: { select: { name: true } },
  branches: { select: { archivedAt: true } },
  memberships: {
    where: { role: 'OWNER' },
    select: {
      user: { select: { ...personNameSelect, email: true, suspendedAt: true } },
    },
  },
  importItems: {
    where: { action: { not: 'FAILED' } },
    select: { action: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 1,
  },
  _count: {
    select: { claims: { where: { status: { in: OPEN_CLAIM_STATUSES } } } },
  },
} satisfies Prisma.RestaurantSelect;

type ListRow = Prisma.RestaurantGetPayload<{ select: typeof listSelect }>;

/** Every restaurant, claimed or not, for the admin panel */
@Injectable()
export class AdminRestaurantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly portal: PortalService,
  ) {}

  async findAll(
    adminId: string,
    { q, claimed, page }: AdminRestaurantListQuery,
  ): Promise<AdminRestaurantListResponse> {
    // As the admin: without it, row-level security would hide every owner
    const db = this.prisma.actingAs({ userId: adminId });
    const where: Prisma.RestaurantWhereInput = {
      ...(claimed !== undefined && {
        claimedAt: claimed ? { not: null } : null,
      }),
      ...(q && { OR: matches(q) }),
    };
    const [rows, total, branchTotal] = await Promise.all([
      db.restaurant.findMany({
        where,
        // The ID breaks ties, so a restaurant can't repeat on the next page
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * ADMIN_RESTAURANTS_PAGE_SIZE,
        take: ADMIN_RESTAURANTS_PAGE_SIZE,
        select: listSelect,
      }),
      db.restaurant.count({ where }),
      db.branch.count({
        where: { archivedAt: null, restaurant: where },
      }),
    ]);

    return {
      items: rows.map(toListItem),
      total,
      branchTotal,
      page,
      pageSize: ADMIN_RESTAURANTS_PAGE_SIZE,
    };
  }

  /** The restaurant's settings, as its owner sees them, for the editor */
  async findOne(adminId: string, id: string): Promise<AdminRestaurantResponse> {
    const [settings, listing] = await Promise.all([
      this.portal.getRestaurant(adminScope(adminId, id)),
      this.prisma.restaurant.findUnique({
        where: { id },
        select: {
          claimedAt: true,
          importItems: { select: { id: true }, take: 1 },
        },
      }),
    ]);
    if (!listing) throw new NotFoundException('Restaurant not found.');
    const claimed = listing.claimedAt !== null;
    return {
      ...settings,
      claimed,
      overwrittenByImport: !claimed && listing.importItems.length > 0,
    };
  }
}

function matches(q: string): Prisma.RestaurantWhereInput[] {
  const text = { contains: escapeLike(q), mode: 'insensitive' as const };
  return [
    { name: text },
    { branches: { some: { name: text } } },
    {
      memberships: {
        some: {
          role: 'OWNER',
          user: { OR: [nameContains(q), { email: text }] },
        },
      },
    },
  ];
}

function toListItem(row: ListRow): AdminRestaurantListItem {
  const branchCount = row.branches.filter((b) => !b.archivedAt).length;
  const owner = row.memberships[0]?.user;
  const imported = row.importItems[0];
  return {
    id: row.id,
    name: row.name,
    cuisine: row.cuisine.name,
    claimedAt: row.claimedAt,
    branchCount,
    archivedBranchCount: row.branches.length - branchCount,
    owner: owner
      ? {
          name: fullName(owner),
          email: owner.email,
          suspended: owner.suspendedAt !== null,
        }
      : null,
    openClaims: row._count.claims,
    lastImport: imported
      ? {
          at: imported.createdAt,
          skippedAsClaimed: imported.action === 'SKIPPED_CLAIMED',
        }
      : null,
  };
}
