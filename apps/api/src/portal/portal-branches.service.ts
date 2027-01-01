import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@repo/db';
import type {
  OpeningHours,
  PortalBranchListResponse,
  PortalBranchResponse,
  PortalBranchSaveRequest,
  PortalBranchUpdateRequest,
} from '@repo/contracts';
import {
  PrismaService,
  type TenantPrismaClient,
} from '../database/prisma.service';
import { fullName, personNameSelect } from '../common/person-name';
import { assertActiveAdmin, lockClaimant } from '../claims/lock-claimant';
import { callerOf } from '../database/tenant-scope';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { StorageService } from '../storage/storage.service';
import { afterCommit } from './after-commit';
import { branchVersion, branchVersionSelect } from './branch-version';
import { BRANCH_NOT_FOUND, lockEditableBranch } from './editable-branch';
import { tagSourceOf, type EditorScope } from './editor-scope';
import { PortalCatalogueService } from './portal-catalogue.service';
import { planTagChanges } from './tag-changes';

export const LAST_BRANCH =
  'This is the restaurant’s last open branch. Diners would no longer find the restaurant, so it can’t be archived.';
export const BRANCH_HAS_MANAGER =
  'This branch has a manager. Move or remove them before archiving it.';
// Only the owner manages staff
export const BRANCH_HAS_MANAGER_ADMIN =
  'This branch has a manager. The owner has to move or remove them before it can be archived.';
const TAGS_CHANGED =
  'This branch’s tags changed while you were editing. Reload and try again.';
export const BRANCH_CHANGED =
  'This branch changed since you opened it. It now shows the latest version: make your change again.';

type TenantTransaction = Parameters<
  Parameters<TenantPrismaClient['$transaction']>[0]
>[0];

const photoOrder: Prisma.BranchPhotoOrderByWithRelationInput[] = [
  { position: 'asc' },
  { createdAt: 'asc' },
];

// What the editor shows: branchVersionSelect (what it saves), plus the rest
const editorSelect = {
  id: true,
  ratingAvg: true,
  ratingCount: true,
  archivedAt: true,
  photos: { select: { id: true, path: true }, orderBy: photoOrder },
  ...branchVersionSelect,
  // The area, hours and tags again, with what the editor also shows of them
  area: { select: { slug: true, name: true, city: true } },
  openingHours: {
    select: { dayOfWeek: true, opensAt: true, closesAt: true },
    orderBy: [{ dayOfWeek: 'asc' }, { opensAt: 'asc' }],
  },
  tags: {
    where: { active: true },
    select: { source: true, tag: { select: { slug: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.BranchSelect;

/**
 * Branches in the owner portal: an owner reaches every branch of their
 * restaurant, a manager only their own (the tenant client narrows to it, so
 * another branch answers 404). Admins edit any restaurant's through the same
 * service (src/admin/), with adminScope() in place of a membership. Every committed change queues the branch's
 * embed job, which also drops the vector of an archived branch.
 */
@Injectable()
export class PortalBranchesService {
  private readonly logger = new Logger(PortalBranchesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly embeddings: EmbeddingsService,
    private readonly catalogue: PortalCatalogueService,
  ) {}

  async list(membership: EditorScope): Promise<PortalBranchListResponse> {
    const db = this.prisma.forTenant(membership);
    const [branches, managers] = await Promise.all([
      db.branch.findMany({
        select: {
          id: true,
          name: true,
          address: true,
          avgPricePerPerson: true,
          ratingAvg: true,
          ratingCount: true,
          archivedAt: true,
          area: { select: { slug: true, name: true } },
          photos: { select: { path: true }, orderBy: photoOrder, take: 1 },
        },
        orderBy: [
          { archivedAt: { sort: 'asc', nulls: 'first' } },
          { name: 'asc' },
        ],
      }),
      db.membership.findMany({
        where: { role: 'MANAGER' },
        select: { branchId: true, user: { select: personNameSelect } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const items = await Promise.all(
      branches.map(async ({ archivedAt, photos, ...branch }) => ({
        ...branch,
        archived: archivedAt !== null,
        managers: managers
          .filter((manager) => manager.branchId === branch.id)
          .map((manager) => ({ name: fullName(manager.user) })),
        coverUrl: photos[0]
          ? await this.storage.getDownloadUrl(photos[0].path, `${branch.name}`)
          : null,
      })),
    );
    return { items };
  }

  async get(
    membership: EditorScope,
    branchId: string,
  ): Promise<PortalBranchResponse> {
    const branch = await this.prisma
      .forTenant(membership)
      .branch.findUnique({ where: { id: branchId }, select: editorSelect });
    if (!branch) throw new NotFoundException(BRANCH_NOT_FOUND);

    const { archivedAt, tags, photos, ...rest } = branch;
    return {
      ...rest,
      archived: archivedAt !== null,
      version: branchVersion(branch),
      tags: tags.map(({ source, tag }) => ({ ...tag, source })),
      photos: await Promise.all(
        photos.map(async (photo, index) => ({
          id: photo.id,
          url: await this.storage.getDownloadUrl(
            photo.path,
            `${branch.name} ${index + 1}`,
          ),
        })),
      ),
    };
  }

  /**
   * Owner only (the tenant client refuses a manager's create): a new branch
   * with its details, hours and tags, in one transaction.
   */
  async create(
    membership: EditorScope,
    input: PortalBranchSaveRequest,
  ): Promise<PortalBranchResponse> {
    const { areaSlug, openingHours, tagSlugs, ...details } = input;
    const areaId = await this.catalogue.areaId(areaSlug);
    const tagIds = await this.catalogue.tagIds(tagSlugs);

    const branchId = await this.prisma
      .forTenant(membership)
      .$transaction(async (tx) => {
        const branch = await tx.branch.create({
          data: { ...details, areaId, restaurantId: membership.restaurantId },
          select: { id: true },
        });
        await this.saveHoursAndTags(tx, membership, branch.id, {
          openingHours,
          tagIds,
        });
        return branch.id;
      });

    await this.queueBranch(membership, branchId);
    return this.get(membership, branchId);
  }

  /**
   * The editor's Save: details, the whole week of hours and the set of tags,
   * in one transaction that first locks the branch. Refused with a 409 if
   * any of them changed since the editor loaded `version`: the form holds
   * them all, so saving it would undo that change.
   */
  async update(
    membership: EditorScope,
    branchId: string,
    input: PortalBranchUpdateRequest,
  ): Promise<PortalBranchResponse> {
    const { areaSlug, openingHours, tagSlugs, version, ...details } = input;
    const areaId = await this.catalogue.areaId(areaSlug);
    const tagIds = await this.catalogue.tagIds(tagSlugs);

    try {
      await this.prisma.forTenant(membership).$transaction(async (tx) => {
        await lockEditableBranch(tx, branchId);
        const current = await tx.branch.findUnique({
          where: { id: branchId },
          select: branchVersionSelect,
        });
        if (!current || branchVersion(current) !== version) {
          throw new ConflictException(BRANCH_CHANGED);
        }
        await tx.branch.update({
          where: { id: branchId },
          data: { ...details, areaId },
        });
        await this.saveHoursAndTags(tx, membership, branchId, {
          openingHours,
          tagIds,
        });
      });
    } catch (error) {
      // BranchTag [branchId, tagId]: an import or AI job added the tag meanwhile
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(TAGS_CHANGED);
      }
      throw error;
    }

    await this.queueBranch(membership, branchId);
    return this.get(membership, branchId);
  }

  /**
   * Replaces the week of hours, and makes the branch's active tags exactly
   * `tagIds`. A removed tag is turned off (`active = false`) rather than
   * deleted, so imports and AI can't bring it back; a tag the staff add has
   * source OWNER, and one an admin adds ADMIN.
   */
  private async saveHoursAndTags(
    tx: TenantTransaction,
    membership: EditorScope,
    branchId: string,
    {
      openingHours,
      tagIds,
    }: { openingHours: OpeningHours[]; tagIds: string[] },
  ): Promise<void> {
    const { restaurantId } = membership;
    const source = tagSourceOf(membership);
    await tx.openingHours.deleteMany({ where: { branchId } });
    if (openingHours.length > 0) {
      await tx.openingHours.createMany({
        data: openingHours.map((period) => ({
          ...period,
          branchId,
          restaurantId,
        })),
      });
    }

    const existing = await tx.branchTag.findMany({
      where: { branchId },
      select: { id: true, tagId: true, active: true },
    });
    const changes = planTagChanges(existing, tagIds);
    if (changes.deactivate.length > 0) {
      await tx.branchTag.updateMany({
        where: { id: { in: changes.deactivate } },
        data: { active: false },
      });
    }
    if (changes.reactivate.length > 0) {
      await tx.branchTag.updateMany({
        where: { id: { in: changes.reactivate } },
        data: { active: true, source },
      });
    }
    if (changes.create.length > 0) {
      await tx.branchTag.createMany({
        data: changes.create.map((tagId) => ({
          branchId,
          restaurantId,
          tagId,
          source,
        })),
      });
    }
  }

  /**
   * Owner or admin. Hides the branch from diners; it is never deleted, since its
   * reviews go with it. Refused for the last open branch (the restaurant would
   * disappear) and for a branch with a manager (they would be left managing a
   * hidden branch).
   *
   * The check needs the restaurant row locked, which takes raw SQL, so this
   * transaction runs on actingAs() with restaurantId in every where clause. It
   * needs the caller: without one, row-level security hides the manager.
   */
  async archive(
    membership: EditorScope,
    branchId: string,
  ): Promise<PortalBranchResponse> {
    const { restaurantId } = membership;
    await this.prisma
      .actingAs(callerOf(membership))
      .$transaction(async (tx) => {
        // Two archives at once could otherwise each see the other branch open.
        // NO KEY UPDATE, not UPDATE: a branch save's foreign-key check takes
        // KEY SHARE on this row while holding the branch, and UPDATE would make
        // the two wait on each other (a deadlock). Archives still queue.
        await tx.$queryRaw`SELECT "id" FROM "Restaurant" WHERE "id" = ${restaurantId} FOR NO KEY UPDATE`;
        if (membership.adminId) {
          // Suspended while waiting, they would no longer see the manager
          assertActiveAdmin(await lockClaimant(tx, membership.adminId));
        }
        const branch = await tx.branch.findFirst({
          where: { id: branchId, restaurantId },
          select: {
            archivedAt: true,
            _count: { select: { managers: { where: { restaurantId } } } },
          },
        });
        if (!branch) throw new NotFoundException(BRANCH_NOT_FOUND);
        if (branch.archivedAt) return;
        if (branch._count.managers > 0) {
          throw new ConflictException(
            membership.role === 'ADMIN'
              ? BRANCH_HAS_MANAGER_ADMIN
              : BRANCH_HAS_MANAGER,
          );
        }
        const open = await tx.branch.count({
          where: { restaurantId, archivedAt: null },
        });
        if (open <= 1) throw new ConflictException(LAST_BRANCH);

        await tx.branch.updateMany({
          where: { id: branchId, restaurantId },
          data: { archivedAt: new Date() },
        });
      });

    await this.queueBranch(membership, branchId);
    return this.get(membership, branchId);
  }

  /** Owner only: shows an archived branch to diners again */
  async restore(
    membership: EditorScope,
    branchId: string,
  ): Promise<PortalBranchResponse> {
    const db = this.prisma.forTenant(membership);
    const { count } = await db.branch.updateMany({
      where: { id: branchId, archivedAt: { not: null } },
      data: { archivedAt: null },
    });
    if (count > 0) await this.queueBranch(membership, branchId);
    // 404 for a branch outside the caller's reach; a live one is left as it is
    return this.get(membership, branchId);
  }

  async queueBranch(membership: EditorScope, branchId: string): Promise<void> {
    await afterCommit(this.logger, `queue branch ${branchId}`, () =>
      this.embeddings.queueBranch(branchId, membership.restaurantId),
    );
  }
}
