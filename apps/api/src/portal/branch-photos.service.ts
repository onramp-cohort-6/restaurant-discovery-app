import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { MAX_BRANCH_PHOTOS, type PortalBranchResponse } from '@repo/contracts';
import type { TenantMembership } from '../auth/membership.service';
import { PrismaService } from '../database/prisma.service';
import { StorageService } from '../storage/storage.service';
import { afterCommit } from './after-commit';
import { assertEditableBranch, lockEditableBranch } from './editable-branch';
import { PortalBranchesService } from './portal-branches.service';

export const TOO_MANY_PHOTOS = `A branch can have at most ${MAX_BRANCH_PHOTOS} photos. Remove one first.`;
export const PHOTO_ORDER_MISMATCH =
  'The photos changed while you were editing. Reload and try again.';

/**
 * A branch's photos: stored under
 * `restaurants/<restaurantId>/branches/<branchId>/photos/<uuid>`, shown in
 * `position` order, the first being the cover.
 */
@Injectable()
export class BranchPhotosService {
  private readonly logger = new Logger(BranchPhotosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly branches: PortalBranchesService,
  ) {}

  /** Adds the photo at the end of the order */
  async add(
    membership: TenantMembership,
    uploadedById: string,
    branchId: string,
    file: Buffer,
  ): Promise<PortalBranchResponse> {
    const db = this.prisma.forTenant(membership);
    // Checked before uploading, and again under the branch lock
    await this.assertRoom(db, branchId);

    const stored = await this.storage.upload(
      {
        kind: 'branchPhoto',
        restaurantId: membership.restaurantId,
        branchId,
      },
      file,
    );
    try {
      await db.$transaction(async (tx) => {
        await lockEditableBranch(tx, branchId);
        const { _count, _max } = await tx.branchPhoto.aggregate({
          where: { branchId },
          _count: true,
          _max: { position: true },
        });
        if (_count >= MAX_BRANCH_PHOTOS) {
          throw new ConflictException(TOO_MANY_PHOTOS);
        }
        await tx.branchPhoto.create({
          data: {
            branchId,
            restaurantId: membership.restaurantId,
            path: stored.key,
            position: (_max.position ?? -1) + 1,
            uploadedById,
          },
        });
      });
    } catch (error) {
      await afterCommit(this.logger, 'delete an unsaved photo', () =>
        this.storage.deleteObject(stored.key),
      );
      throw error;
    }

    await this.branches.queueBranch(membership, branchId);
    return this.branches.get(membership, branchId);
  }

  /** `photoIds` must list every photo of the branch once, in the new order */
  async reorder(
    membership: TenantMembership,
    branchId: string,
    photoIds: readonly string[],
  ): Promise<PortalBranchResponse> {
    await this.prisma.forTenant(membership).$transaction(async (tx) => {
      await lockEditableBranch(tx, branchId);
      const photos = await tx.branchPhoto.findMany({
        where: { branchId },
        select: { id: true },
      });
      const current = new Set(photos.map((photo) => photo.id));
      const sent = new Set(photoIds);
      if (
        sent.size !== photoIds.length ||
        sent.size !== current.size ||
        photoIds.some((id) => !current.has(id))
      ) {
        throw new BadRequestException(PHOTO_ORDER_MISMATCH);
      }
      for (const [position, id] of photoIds.entries()) {
        await tx.branchPhoto.updateMany({
          where: { id, branchId },
          data: { position },
        });
      }
    });

    await this.branches.queueBranch(membership, branchId);
    return this.branches.get(membership, branchId);
  }

  async remove(
    membership: TenantMembership,
    branchId: string,
    photoId: string,
  ): Promise<PortalBranchResponse> {
    const path = await this.prisma
      .forTenant(membership)
      .$transaction(async (tx) => {
        await lockEditableBranch(tx, branchId);
        const photo = await tx.branchPhoto.findFirst({
          where: { id: photoId, branchId },
          select: { path: true },
        });
        if (!photo) throw new NotFoundException('Photo not found.');
        await tx.branchPhoto.deleteMany({ where: { id: photoId, branchId } });
        return photo.path;
      });

    await afterCommit(this.logger, 'delete a removed photo', () =>
      this.storage.deleteObject(path),
    );
    await this.branches.queueBranch(membership, branchId);
    return this.branches.get(membership, branchId);
  }

  private async assertRoom(
    db: ReturnType<PrismaService['forTenant']>,
    branchId: string,
  ): Promise<void> {
    await assertEditableBranch(db, branchId);
    const count = await db.branchPhoto.count({ where: { branchId } });
    if (count >= MAX_BRANCH_PHOTOS) {
      throw new ConflictException(TOO_MANY_PHOTOS);
    }
  }
}
