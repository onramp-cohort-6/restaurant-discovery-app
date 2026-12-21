import { InjectQueue } from '@nestjs/bullmq';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Queue } from 'bullmq';
import { Prisma } from '@repo/db';
import {
  ADMIN_CLAIMS_PAGE_SIZE,
  type AdminClaimListQuery,
  type AdminClaimListResponse,
  type AdminClaimResponse,
  type ClaimDocumentUrlResponse,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  CLAIMS_JOBS,
  CLAIMS_QUEUE,
  OPEN_CLAIM_STATUSES,
  type BackfillReviewsJobData,
} from './claims.constants';
import { adminClaimSelect, toAdminClaimResponse } from './claims.mapper';
import { lockClaimant } from './lock-claimant';

const ANOTHER_CLAIM_APPROVED =
  'Another claim for this restaurant was approved.';

/**
 * The admin claims queue: approve, reject, or ask for more proof
 */
@Injectable()
export class AdminClaimsService {
  private readonly logger = new Logger(AdminClaimsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    @InjectQueue(CLAIMS_QUEUE)
    private readonly claimsQueue: Queue<BackfillReviewsJobData>,
  ) {}

  async findAll(query: AdminClaimListQuery): Promise<AdminClaimListResponse> {
    const where: Prisma.ClaimWhereInput = { status: query.status };
    const [rows, total] = await Promise.all([
      this.prisma.claim.findMany({
        where,
        // The ID breaks ties, so a claim can't repeat on the next page
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * ADMIN_CLAIMS_PAGE_SIZE,
        take: ADMIN_CLAIMS_PAGE_SIZE,
        select: adminClaimSelect,
      }),
      this.prisma.claim.count({ where }),
    ]);

    return {
      items: rows.map(toAdminClaimResponse),
      total,
      page: query.page,
      pageSize: ADMIN_CLAIMS_PAGE_SIZE,
    };
  }

  async findOne(id: string): Promise<AdminClaimResponse> {
    const claim = await this.prisma.claim.findUnique({
      where: { id },
      select: adminClaimSelect,
    });
    if (!claim) throw new NotFoundException('Claim not found.');
    return toAdminClaimResponse(claim);
  }

  async getDocumentUrl(
    claimId: string,
    documentId: string,
  ): Promise<ClaimDocumentUrlResponse> {
    const document = await this.prisma.claimDocument.findFirst({
      where: { id: documentId, claimId },
      select: { path: true, originalName: true },
    });
    if (!document) throw new NotFoundException('Document not found.');
    return {
      url: await this.storage.getDownloadUrl(
        document.path,
        document.originalName,
      ),
    };
  }

  /**
   * Makes the claimant the owner, and rejects the other open claims on the
   * restaurant, in one transaction
   */
  async approve(adminId: string, id: string): Promise<AdminClaimResponse> {
    const restaurantId = await this.runApproval(adminId, id);

    // After the commit: Redis can't join the transaction. Not awaited, because
    // adding a job retries for minutes while Redis is down.
    void this.queueReviewBackfill(restaurantId);

    return this.findOne(id);
  }

  async reject(
    adminId: string,
    id: string,
    reason: string,
  ): Promise<AdminClaimResponse> {
    const { count } = await this.prisma.claim.updateMany({
      where: { id, status: { in: OPEN_CLAIM_STATUSES } },
      data: decision('REJECTED', adminId, reason),
    });
    if (count === 0) await this.throwNotOpen(id);
    return this.findOne(id);
  }

  async requestInfo(
    adminId: string,
    id: string,
    reason: string,
  ): Promise<AdminClaimResponse> {
    const { count } = await this.prisma.claim.updateMany({
      where: { id, status: 'PENDING' },
      data: decision('NEEDS_INFO', adminId, reason),
    });
    if (count === 0) await this.throwNotOpen(id);
    return this.findOne(id);
  }

  // The approval stands even if this fails, so it logs instead of throwing
  private async queueReviewBackfill(restaurantId: string): Promise<void> {
    try {
      await this.claimsQueue.add(
        CLAIMS_JOBS.BACKFILL_REVIEWS,
        { restaurantId },
        { jobId: `${CLAIMS_JOBS.BACKFILL_REVIEWS}-${restaurantId}` },
      );
    } catch (error) {
      this.logger.error(
        `Could not queue the review backfill for restaurant ${restaurantId}`,
        error,
      );
    }
  }

  private async runApproval(adminId: string, id: string): Promise<string> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const claim = await tx.claim.findUnique({
          where: { id },
          select: { restaurantId: true, claimantId: true },
        });
        if (!claim) throw new NotFoundException('Claim not found.');
        const { restaurantId, claimantId } = claim;

        // First, because it locks the restaurant: of two approvals racing, the
        // second waits here and then finds claimedAt already set
        const claimed = await tx.restaurant.updateMany({
          where: { id: restaurantId, claimedAt: null },
          data: { claimedAt: new Date() },
        });
        if (claimed.count === 0) {
          throw new ConflictException(
            'This restaurant has already been claimed.',
          );
        }

        const claimant = await lockClaimant(tx, claimantId);

        const approved = await tx.claim.updateMany({
          where: { id, status: { in: OPEN_CLAIM_STATUSES } },
          data: decision('APPROVED', adminId, null),
        });
        if (approved.count === 0) {
          throw new ConflictException('This claim was already decided.');
        }

        // The claimant's account may have changed since they sent the claim
        const membership = await tx.membership.findFirst({
          where: { userId: claimantId },
          select: { id: true },
        });
        if (membership) {
          throw new ConflictException(
            'The claimant already belongs to a restaurant.',
          );
        }
        if (claimant?.role !== 'MEMBER' || claimant.suspendedAt) {
          throw new ConflictException(
            "The claimant's account can't own a restaurant: it is suspended or an admin.",
          );
        }

        await tx.membership.create({
          data: { userId: claimantId, restaurantId, role: 'OWNER' },
        });
        await tx.claim.updateMany({
          where: {
            restaurantId,
            id: { not: id },
            status: { in: OPEN_CLAIM_STATUSES },
          },
          data: decision('REJECTED', adminId, ANOTHER_CLAIM_APPROVED),
        });

        return restaurantId;
      });
    } catch (error) {
      // Membership_one_owner_per_user or _per_restaurant
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'The claimant or the restaurant already has an owner membership.',
        );
      }
      throw error;
    }
  }

  private async throwNotOpen(id: string): Promise<never> {
    const claim = await this.prisma.claim.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!claim) throw new NotFoundException('Claim not found.');
    throw new ConflictException(
      claim.status === 'NEEDS_INFO'
        ? 'This claim is already waiting for more proof.'
        : 'This claim was already decided.',
    );
  }
}

function decision(
  status: 'APPROVED' | 'REJECTED' | 'NEEDS_INFO',
  adminId: string,
  decisionReason: string | null,
) {
  return {
    status,
    decisionReason,
    reviewedById: adminId,
    reviewedAt: new Date(),
  };
}
