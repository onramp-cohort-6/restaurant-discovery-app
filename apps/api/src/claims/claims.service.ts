import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@repo/db';
import type {
  ClaimCreateRequest,
  ClaimDocumentsRequest,
  ClaimListResponse,
  ClaimResponse,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CLAIM_CHANGED, OPEN_CLAIM_STATUSES } from './claims.constants';
import { claimSelect } from './claims.mapper';
import { lockClaimant } from './lock-claimant';

export type UploadedDocument = Pick<
  Express.Multer.File,
  'buffer' | 'originalname'
>;

const ALREADY_CLAIMED = 'This restaurant has already been claimed.';
const ADMIN_CLAIMANT = 'An admin can’t claim a restaurant.';
const ALREADY_A_MEMBER =
  'Your account already belongs to a restaurant. Use a separate account to claim another.';
const OPEN_CLAIM_EXISTS =
  'You already have an open claim. Wait for a decision before sending another.';
const MAX_FILENAME_LENGTH = 255;

/**
 * Ownership claims, from the claimant's side. Admin decisions are in
 * AdminClaimsService.
 */
@Injectable()
export class ClaimsService {
  private readonly logger = new Logger(ClaimsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async findMine(claimantId: string): Promise<ClaimListResponse> {
    const items = await this.prisma.claim.findMany({
      where: { claimantId },
      orderBy: { createdAt: 'desc' },
      select: claimSelect,
    });
    return { items };
  }

  async create(
    claimantId: string,
    input: ClaimCreateRequest,
    files: UploadedDocument[],
  ): Promise<ClaimResponse> {
    this.requireFiles(files);
    // Checked before uploading anything, and the parts that can change
    // meanwhile are checked again in the transaction
    await this.assertCanClaim(claimantId, input.restaurantId);

    const claimId = randomUUID();
    return this.withUploads(claimId, files, async (documents) => {
      try {
        return await this.prisma
          .actingAs({ userId: claimantId })
          .$transaction(async (tx) => {
            // Waits for an approval in progress, and makes the next one wait for
            // this claim, so no open claim is left on a claimed restaurant
            const [restaurant] = await tx.$queryRaw<
              { claimedAt: Date | null }[]
            >`SELECT "claimedAt" FROM "Restaurant" WHERE "id" = ${input.restaurantId} FOR SHARE`;
            if (!restaurant)
              throw new NotFoundException('Restaurant not found.');
            if (restaurant.claimedAt) {
              throw new ConflictException(ALREADY_CLAIMED);
            }

            // Their other claim may have been approved during the upload
            const claimant = await lockClaimant(tx, claimantId);
            if (claimant?.suspendedAt) {
              throw new ForbiddenException('This account is suspended.');
            }
            // Or an admin may have made them one
            if (claimant?.role !== 'MEMBER') {
              throw new ForbiddenException(ADMIN_CLAIMANT);
            }
            const membership = await tx.membership.findFirst({
              where: { userId: claimantId },
              select: { id: true },
            });
            if (membership) throw new ForbiddenException(ALREADY_A_MEMBER);

            return tx.claim.create({
              data: {
                id: claimId,
                claimantId,
                ...input,
                documents: { create: documents },
              },
              select: claimSelect,
            });
          });
      } catch (error) {
        // Claim_one_open_claim_per_user: a second request won the race
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          throw new ConflictException(OPEN_CLAIM_EXISTS);
        }
        throw error;
      }
    });
  }

  /**
   * Answers "we need more proof" and puts the claim back in the admin queue.
   * The files answer the request the claimant saw (`seen.updatedAt`): if the
   * admin has asked for something else since, or decided, it answers 409.
   */
  async addDocuments(
    claimantId: string,
    claimId: string,
    seen: ClaimDocumentsRequest,
    files: UploadedDocument[],
  ): Promise<ClaimResponse> {
    this.requireFiles(files);
    const seenAt = new Date(seen.updatedAt);
    const claim = await this.prisma.claim.findFirst({
      where: { id: claimId, claimantId },
      select: { status: true, updatedAt: true },
    });
    if (!claim) throw new NotFoundException('Claim not found.');

    const notWaiting = new ConflictException(
      'This claim is not waiting for more documents.',
    );
    if (claim.status !== 'NEEDS_INFO') throw notWaiting;
    // Checked before uploading anything, and again in the transaction
    if (claim.updatedAt.getTime() !== seenAt.getTime()) {
      throw new ConflictException(CLAIM_CHANGED);
    }

    return this.withUploads(claimId, files, (documents) =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.claim.updateMany({
          where: {
            id: claimId,
            claimantId,
            status: 'NEEDS_INFO',
            updatedAt: seenAt,
          },
          data: { status: 'PENDING' },
        });
        if (count === 0) {
          const now = await tx.claim.findFirst({
            where: { id: claimId, claimantId },
            select: { status: true },
          });
          throw now?.status === 'NEEDS_INFO'
            ? new ConflictException(CLAIM_CHANGED)
            : notWaiting;
        }

        return tx.claim.update({
          where: { id: claimId },
          data: { documents: { create: documents } },
          select: claimSelect,
        });
      }),
    );
  }

  private requireFiles(files: UploadedDocument[]): void {
    if (files.length === 0) {
      throw new BadRequestException(
        'Attach at least one registration document.',
      );
    }
  }

  private async assertCanClaim(
    claimantId: string,
    restaurantId: string,
  ): Promise<void> {
    const [restaurant, membership, openClaim] = await Promise.all([
      this.prisma.restaurant.findUnique({
        where: { id: restaurantId },
        select: { claimedAt: true },
      }),
      this.prisma.actingAs({ userId: claimantId }).membership.findFirst({
        where: { userId: claimantId },
        select: { id: true },
      }),
      this.prisma.claim.findFirst({
        where: { claimantId, status: { in: OPEN_CLAIM_STATUSES } },
        select: { id: true },
      }),
    ]);

    if (!restaurant) throw new NotFoundException('Restaurant not found.');
    if (membership) throw new ForbiddenException(ALREADY_A_MEMBER);
    if (restaurant.claimedAt) throw new ConflictException(ALREADY_CLAIMED);
    if (openClaim) throw new ConflictException(OPEN_CLAIM_EXISTS);
  }

  /**
   * Uploads the files, then runs `save` with their rows. If any upload or
   * `save` fails, deletes what was uploaded so no file is left without a row.
   */
  private async withUploads<T>(
    claimId: string,
    files: UploadedDocument[],
    save: (
      documents: Prisma.ClaimDocumentCreateWithoutClaimInput[],
    ) => Promise<T>,
  ): Promise<T> {
    const uploads = await Promise.allSettled(
      files.map((file) =>
        this.storage.upload({ kind: 'claimDocument', claimId }, file.buffer),
      ),
    );
    const stored = uploads.flatMap((upload) =>
      upload.status === 'fulfilled' ? [upload.value] : [],
    );

    try {
      const failed = uploads.find((upload) => upload.status === 'rejected');
      if (failed) throw failed.reason;

      return await save(
        stored.map(({ key, contentType, size }, i) => ({
          path: key,
          originalName: displayName(files[i]?.originalname),
          mimeType: contentType,
          sizeBytes: size,
        })),
      );
    } catch (error) {
      await Promise.all(
        stored.map(({ key }) =>
          this.storage.deleteObject(key).catch((cleanupError: unknown) => {
            this.logger.error(
              `Could not delete orphaned object ${key}`,
              cleanupError,
            );
          }),
        ),
      );
      throw error;
    }
  }
}

// Split by character, not by UTF-16 unit, so a cut can't leave half an emoji
function displayName(filename: string | undefined): string {
  return (
    [...(filename ?? '')].slice(0, MAX_FILENAME_LENGTH).join('') || 'document'
  );
}
