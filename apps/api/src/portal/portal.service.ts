import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type {
  PortalContextResponse,
  PortalRestaurantResponse,
  PortalRestaurantUpdateRequest,
} from '@repo/contracts';
import type { TenantMembership } from '../auth/membership.service';
import { PrismaService } from '../database/prisma.service';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { StorageService } from '../storage/storage.service';
import { afterCommit } from './after-commit';
import type { EditorScope } from './editor-scope';
import { PortalCatalogueService } from './portal-catalogue.service';
import { inboxTab } from './portal-reviews.service';

const RESTAURANT_NOT_FOUND = 'Restaurant not found.';

/**
 * The owner portal's shell and the restaurant's settings. Every query goes
 * through the caller's tenant client.
 */
@Injectable()
export class PortalService {
  private readonly logger = new Logger(PortalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly embeddings: EmbeddingsService,
    private readonly catalogue: PortalCatalogueService,
  ) {}

  async getContext(
    membership: TenantMembership,
  ): Promise<PortalContextResponse> {
    const db = this.prisma.forTenant(membership);
    const [restaurant, branchCount, branch, needsReplyCount] =
      await Promise.all([
        db.restaurant.findUnique({
          where: { id: membership.restaurantId },
          select: { id: true, name: true, logoPath: true },
        }),
        db.branch.count({ where: { archivedAt: null } }),
        membership.branchId
          ? db.branch.findUnique({
              where: { id: membership.branchId },
              select: { id: true, name: true },
            })
          : null,
        db.review.count({ where: inboxTab('NEEDS_REPLY') }),
      ]);
    if (!restaurant) throw new NotFoundException(RESTAURANT_NOT_FOUND);

    return {
      role: membership.role,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        logoUrl: await this.logoUrl(restaurant),
        branchCount,
      },
      branch,
      needsReplyCount,
    };
  }

  async getRestaurant(
    membership: EditorScope,
  ): Promise<PortalRestaurantResponse> {
    const db = this.prisma.forTenant(membership);
    const [restaurant, branchCount] = await Promise.all([
      db.restaurant.findUnique({
        where: { id: membership.restaurantId },
        select: {
          id: true,
          name: true,
          description: true,
          logoPath: true,
          cuisine: { select: { slug: true, name: true } },
        },
      }),
      db.branch.count({ where: { archivedAt: null } }),
    ]);
    if (!restaurant) throw new NotFoundException(RESTAURANT_NOT_FOUND);

    const { logoPath: _logoPath, ...rest } = restaurant;
    return {
      ...rest,
      logoUrl: await this.logoUrl(restaurant),
      branchCount,
    };
  }

  /**
   * Saves the fields that changed. A change to the name, description or
   * cuisine is in every branch's search text, so it queues all live branches.
   */
  async updateRestaurant(
    membership: EditorScope,
    input: PortalRestaurantUpdateRequest,
  ): Promise<PortalRestaurantResponse> {
    const db = this.prisma.forTenant(membership);
    const cuisineId =
      input.cuisineSlug === undefined
        ? undefined
        : await this.catalogue.cuisineId(input.cuisineSlug);

    const current = await db.restaurant.findUnique({
      where: { id: membership.restaurantId },
      select: { name: true, description: true, cuisineId: true },
    });
    if (!current) throw new NotFoundException(RESTAURANT_NOT_FOUND);

    const changes = {
      ...(input.name !== undefined &&
        input.name !== current.name && { name: input.name }),
      ...(input.description !== undefined &&
        input.description !== current.description && {
          description: input.description,
        }),
      ...(cuisineId !== undefined &&
        cuisineId !== current.cuisineId && { cuisineId }),
    };

    if (Object.keys(changes).length > 0) {
      await db.restaurant.update({
        where: { id: membership.restaurantId },
        data: changes,
      });
      await afterCommit(this.logger, 'queue the restaurant’s branches', () =>
        this.embeddings.queueRestaurant(membership.restaurantId),
      );
    }
    return this.getRestaurant(membership);
  }

  /**
   * Stores a new logo under `restaurants/<id>/logo/<uuid>` and deletes the
   * old file once the row points at the new one.
   */
  async uploadLogo(
    membership: EditorScope,
    file: Buffer,
  ): Promise<PortalRestaurantResponse> {
    const stored = await this.storage.upload(
      { kind: 'restaurantLogo', restaurantId: membership.restaurantId },
      file,
    );
    let oldPath: string | null;
    try {
      oldPath = await this.replaceLogoPath(membership, stored.key);
    } catch (error) {
      await afterCommit(this.logger, 'delete an unsaved logo', () =>
        this.storage.deleteObject(stored.key),
      );
      throw error;
    }
    await this.deleteOldLogo(oldPath);
    return this.getRestaurant(membership);
  }

  async removeLogo(membership: EditorScope): Promise<PortalRestaurantResponse> {
    const oldPath = await this.replaceLogoPath(membership, null);
    await this.deleteOldLogo(oldPath);
    return this.getRestaurant(membership);
  }

  /**
   * Sets `logoPath` and returns the one it replaced. The restaurant row is
   * locked first (NO KEY UPDATE, as archiving does, so a branch save's
   * foreign-key check isn't blocked), so two changes at once each get the path
   * they replaced and no file is left in the bucket unused. The lock takes raw SQL, so this
   * runs on PrismaService with restaurantId in every where clause.
   */
  private replaceLogoPath(
    membership: EditorScope,
    logoPath: string | null,
  ): Promise<string | null> {
    const { restaurantId } = membership;
    return this.prisma.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<{ logoPath: string | null }[]>`
        SELECT "logoPath" FROM "Restaurant" WHERE "id" = ${restaurantId} FOR NO KEY UPDATE`;
      if (!current) throw new NotFoundException(RESTAURANT_NOT_FOUND);
      await tx.restaurant.update({
        where: { id: restaurantId },
        data: { logoPath },
      });
      return current.logoPath;
    });
  }

  private async deleteOldLogo(path: string | null): Promise<void> {
    if (!path) return;
    await afterCommit(this.logger, 'delete the replaced logo', () =>
      this.storage.deleteObject(path),
    );
  }

  private logoUrl(restaurant: {
    name: string;
    logoPath: string | null;
  }): Promise<string | null> {
    return restaurant.logoPath
      ? this.storage.getDownloadUrl(
          restaurant.logoPath,
          `${restaurant.name} logo`,
        )
      : Promise.resolve(null);
  }
}
