import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@repo/db';
import {
  MY_REVIEW_LIST_PAGE_SIZE,
  type MyReview,
  type MyReviewListQuery,
  type MyReviewListResponse,
  type ReviewCreateRequest,
  type ReviewEligibilityResponse,
  type ReviewUpdateRequest,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import {
  deleteAnalysisOf,
  deleteOutputFrom,
  lockBranch,
  recalculateRating,
  type ChangedReview,
} from './review-write';
import { myReviewSelect, toMyReview } from './reviews.mapper';

/** One review per diner per branch every 7 days. */
export const REVIEW_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

const BRANCH_NOT_FOUND = 'Branch not found';
const REVIEW_NOT_FOUND = 'Review not found';
const OWN_RESTAURANT = "Owners and managers can't review their own restaurant.";
const TOO_SOON = 'You can review the same place once every 7 days.';
const HIDDEN = "A moderator hid this review, so it can't be edited.";

// What a write needs, and the review itself, to see whether an edit changes it
const ownReviewSelect = {
  ...myReviewSelect,
  branchId: true,
  restaurantId: true,
} satisfies Prisma.ReviewSelect;
type OwnReview = Prisma.ReviewGetPayload<{ select: typeof ownReviewSelect }>;

/**
 * A diner's own reviews: writing, editing, deleting and listing them. The
 * reviews on a branch page are read by BranchesService.
 *
 * Diners write across restaurants, so this acts for the diner, not for a
 * restaurant: every write has restaurantId in its where clause, and reviews
 * are read by the diner's own userId.
 */
@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: EmbeddingsService,
  ) {}

  // `now` is a parameter so tests can fix the clock
  async create(
    userId: string,
    branchId: string,
    input: ReviewCreateRequest,
    now: Date = new Date(),
  ): Promise<MyReview> {
    const review = await this.prisma
      .actingAs({ userId })
      .$transaction(async (tx) => {
        const branch = await lockBranch(tx, branchId);
        if (!branch || branch.archivedAt) {
          throw new NotFoundException(BRANCH_NOT_FOUND);
        }
        const { restaurantId } = branch;

        if (await this.isStaff(tx, userId, restaurantId)) {
          throw new ForbiddenException(OWN_RESTAURANT);
        }
        if (await this.findRecent(tx, userId, branchId, now)) {
          throw new ConflictException(TOO_SOON);
        }

        const created = await tx.review.create({
          data: { ...input, userId, branchId, restaurantId },
          select: myReviewSelect,
        });
        await recalculateRating(tx, branch);
        return created;
      });
    // Nothing to embed again: a branch's vector holds its summary, not its
    // reviews, and no stored output quotes a new review
    return toMyReview(review);
  }

  async update(
    userId: string,
    id: string,
    changes: ReviewUpdateRequest,
    now: Date = new Date(),
  ): Promise<MyReview> {
    const { review, updated } = await this.prisma
      .actingAs({ userId })
      .$transaction(async (tx) => {
        const review = await this.lockOwnReview(tx, userId, id);
        if (review.hiddenAt) {
          throw new ConflictException(HIDDEN);
        }
        // The same review sent again would delete the AI output, and pay to embed
        // the branch again, for nothing
        if (!isChanged(review, changes)) {
          return { review, updated: null };
        }

        const updated = await tx.review.update({
          where: { id, restaurantId: review.restaurantId },
          data: { ...changes, editedAt: now },
          select: myReviewSelect,
        });
        await deleteOutputFrom(tx, review);
        await deleteAnalysisOf(tx, review);
        await recalculateRating(tx, branchOf(review));
        return { review, updated };
      });
    if (!updated) return toMyReview(review);

    void this.queueBranch(review);
    return toMyReview(updated);
  }

  async remove(
    userId: string,
    id: string,
    now: Date = new Date(),
  ): Promise<void> {
    const review = await this.prisma
      .actingAs({ userId })
      .$transaction(async (tx) => {
        const review = await this.lockOwnReview(tx, userId, id);

        await tx.review.update({
          where: { id, restaurantId: review.restaurantId },
          data: { deletedAt: now },
          select: { id: true },
        });
        await deleteOutputFrom(tx, review);
        await recalculateRating(tx, branchOf(review));
        return review;
      });

    void this.queueBranch(review);
  }

  // The one list that doesn't read VisibleReview: the author still sees a
  // review an admin hid, marked as hidden
  async findMine(
    userId: string,
    { page }: MyReviewListQuery,
  ): Promise<MyReviewListResponse> {
    const pageSize = MY_REVIEW_LIST_PAGE_SIZE;
    const where: Prisma.ReviewWhereInput = { userId, deletedAt: null };
    const [rows, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        // The ID breaks ties, so a review can't repeat on the next page
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: myReviewSelect,
      }),
      this.prisma.review.count({ where }),
    ]);
    return { items: rows.map(toMyReview), total, page, pageSize };
  }

  // The same rules as create(), so the page can say no before the diner writes
  async checkEligibility(
    userId: string,
    branchId: string,
    now: Date = new Date(),
  ): Promise<ReviewEligibilityResponse> {
    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, archivedAt: null },
      select: {
        id: true,
        name: true,
        area: { select: { name: true } },
        address: true,
        restaurantId: true,
      },
    });
    if (!branch) {
      throw new NotFoundException(BRANCH_NOT_FOUND);
    }
    const { restaurantId, ...summary } = branch;

    if (
      await this.isStaff(this.prisma.actingAs({ userId }), userId, restaurantId)
    ) {
      return {
        branch: summary,
        status: 'OWN_RESTAURANT',
        nextReviewAt: null,
        recentReview: null,
      };
    }
    const recent = await this.findRecent(this.prisma, userId, branchId, now);
    return {
      branch: summary,
      status: recent ? 'TOO_SOON' : 'ALLOWED',
      nextReviewAt: recent
        ? new Date(recent.createdAt.getTime() + REVIEW_INTERVAL_MS)
        : null,
      recentReview: recent && !recent.deletedAt ? toMyReview(recent) : null,
    };
  }

  /**
   * Locks the branch, then reads the caller's review again: an admin may have
   * hidden it, or another tab deleted it, while this request waited. Someone
   * else's review answers 404, like one that doesn't exist.
   */
  private async lockOwnReview(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<OwnReview> {
    const found = await tx.review.findFirst({
      where: { id, userId },
      select: { branchId: true }, // Never changes, so safe to read unlocked
    });
    if (!found) {
      throw new NotFoundException(REVIEW_NOT_FOUND);
    }
    await lockBranch(tx, found.branchId);

    const review = await tx.review.findFirst({
      where: { id, userId, deletedAt: null },
      select: ownReviewSelect,
    });
    if (!review) {
      throw new NotFoundException(REVIEW_NOT_FOUND);
    }
    // Also for a review they wrote before they ran the place
    if (await this.isStaff(tx, userId, review.restaurantId)) {
      throw new ForbiddenException(OWN_RESTAURANT);
    }
    return review;
  }

  private async isStaff(
    db: Prisma.TransactionClient,
    userId: string,
    restaurantId: string,
  ): Promise<boolean> {
    const membership = await db.membership.findUnique({
      where: { userId_restaurantId: { userId, restaurantId } },
      select: { id: true },
    });
    return membership !== null;
  }

  /**
   * The caller's review of the branch from the last 7 days. Deleted and hidden
   * ones count too: otherwise deleting a review and posting it again would get
   * round the limit, and round a moderator.
   */
  private findRecent(
    db: Prisma.TransactionClient,
    userId: string,
    branchId: string,
    now: Date,
  ) {
    return db.review.findFirst({
      where: {
        userId,
        branchId,
        createdAt: { gt: new Date(now.getTime() - REVIEW_INTERVAL_MS) },
      },
      orderBy: { createdAt: 'desc' },
      select: { ...myReviewSelect, deletedAt: true },
    });
  }

  /**
   * Embeds the branch again, now that its vector is deleted. Called after the
   * commit, because Redis can't join the transaction, and not awaited, because
   * adding a job retries for minutes while Redis is down. The review change
   * stands even if this fails, so it logs instead of throwing.
   */
  private async queueBranch({
    branchId,
    restaurantId,
  }: ChangedReview): Promise<void> {
    try {
      await this.embeddings.queueBranch(branchId, restaurantId);
    } catch (error) {
      this.logger.error(
        `Could not queue the embedding of branch ${branchId}`,
        error,
      );
    }
  }
}

// A field left out stays as it is; the others are numbers, text or null
const isChanged = (review: OwnReview, changes: ReviewUpdateRequest) =>
  Object.entries(changes).some(
    ([field, value]) =>
      value !== undefined &&
      value !== review[field as keyof ReviewUpdateRequest],
  );

const branchOf = ({ branchId, restaurantId }: ChangedReview) => ({
  id: branchId,
  restaurantId,
});
