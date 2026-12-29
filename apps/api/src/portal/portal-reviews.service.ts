import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@repo/db';
import {
  PORTAL_REVIEW_LIST_PAGE_SIZE,
  type PortalReview,
  type PortalReviewListQuery,
  type PortalReviewListResponse,
  type PortalReviewReplyRequest,
  type PortalReviewReplyUpdateRequest,
  type PortalReviewReplyVersion,
  type PortalReviewStatus,
} from '@repo/contracts';
import { personNameSelect } from '../common/person-name';
import type { TenantMembership } from '../auth/membership.service';
import { reviewAuthorName } from '../branches/review-author';
import {
  PrismaService,
  type TenantPrismaClient,
} from '../database/prisma.service';
import { replySelect, toReviewReply } from '../reviews/review-reply';

export const NOT_IN_INBOX = 'This review isn’t in your inbox any more.';
export const ALREADY_REPLIED = 'This review already has a reply.';
export const REPLY_NOT_FOUND = 'This reply isn’t there any more.';
export const REPLY_CHANGED =
  'This reply changed since you opened it. It now shows the latest version: check it, then try again.';

/**
 * The reviews staff see and can answer: the ones diners see, on open branches.
 * The first two conditions are VisibleReview's, written out because a tenant
 * client refuses the raw SQL that reading the view takes.
 */
const inInbox = {
  deletedAt: null,
  hiddenAt: null,
  branch: { archivedAt: null },
} satisfies Prisma.ReviewWhereInput;

/** One tab of the inbox */
export const inboxTab = (
  status: PortalReviewStatus,
): Prisma.ReviewWhereInput => ({
  ...inInbox,
  reply: status === 'REPLIED' ? { isNot: null } : { is: null },
});

const portalReplySelect = {
  ...replySelect,
  updatedAt: true,
} satisfies Prisma.ReviewReplySelect;

const portalReviewSelect = {
  id: true,
  branch: { select: { id: true, name: true } },
  source: true,
  authorName: true,
  user: { select: personNameSelect },
  rating: true,
  foodRating: true,
  serviceRating: true,
  valueRating: true,
  quietRating: true,
  body: true,
  createdAt: true,
  editedAt: true,
  reply: { select: portalReplySelect },
} satisfies Prisma.ReviewSelect;
type PortalReviewRow = Prisma.ReviewGetPayload<{
  select: typeof portalReviewSelect;
}>;

/**
 * The staff's reviews inbox, and the restaurant's one public reply to each
 * review. Every query goes through the caller's tenant client, so an owner
 * reaches every branch of their restaurant and a manager only their own.
 *
 * A reply isn't in the branch's search text and changes no rating, so there is
 * nothing to queue or recalculate.
 */
@Injectable()
export class PortalReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    membership: TenantMembership,
    { status, branchId, page }: PortalReviewListQuery,
  ): Promise<PortalReviewListResponse> {
    const db = this.prisma.forTenant(membership);
    const pageSize = PORTAL_REVIEW_LIST_PAGE_SIZE;
    const tab = (of: PortalReviewStatus) => ({ ...inboxTab(of), branchId });

    const [rows, needsReply, replied] = await Promise.all([
      db.review.findMany({
        where: tab(status),
        // The ID breaks ties, so a review can't repeat on the next page
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: portalReviewSelect,
      }),
      db.review.count({ where: tab('NEEDS_REPLY') }),
      db.review.count({ where: tab('REPLIED') }),
    ]);
    return {
      items: rows.map(toPortalReview),
      total: status === 'REPLIED' ? replied : needsReply,
      counts: { needsReply, replied },
      page,
      pageSize,
    };
  }

  async reply(
    membership: TenantMembership,
    userId: string,
    reviewId: string,
    { body }: PortalReviewReplyRequest,
  ): Promise<PortalReview> {
    const db = this.prisma.forTenant(membership);
    const review = await this.find(db, reviewId);
    try {
      const reply = await db.reviewReply.create({
        data: {
          reviewId,
          restaurantId: membership.restaurantId,
          authorId: userId,
          body,
        },
        select: portalReplySelect,
      });
      return { ...review, reply: toPortalReply(reply) };
    } catch (error) {
      // ReviewReply [reviewId, restaurantId]: the owner and a manager can
      // reply at the same moment, and only the first one gets in
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(ALREADY_REPLIED);
      }
      throw error;
    }
  }

  /**
   * Refused if the reply changed since the caller opened it (`updatedAt`), so
   * the owner and a manager can't undo each other's edits
   */
  async editReply(
    membership: TenantMembership,
    userId: string,
    reviewId: string,
    { body, updatedAt }: PortalReviewReplyUpdateRequest,
  ): Promise<PortalReview> {
    const db = this.prisma.forTenant(membership);
    const { count } = await db.reviewReply.updateMany({
      where: { reviewId, updatedAt: new Date(updatedAt), review: inInbox },
      // Diners see who replied, so whoever wrote this text signs it
      data: { body, authorId: userId },
    });
    const review = await this.find(db, reviewId);
    if (count === 1) return review;
    throw refusal(review);
  }

  /** Refused like an edit, so nobody deletes a text they haven't seen */
  async removeReply(
    membership: TenantMembership,
    reviewId: string,
    { updatedAt }: PortalReviewReplyVersion,
  ): Promise<void> {
    const db = this.prisma.forTenant(membership);
    const { count } = await db.reviewReply.deleteMany({
      where: { reviewId, updatedAt: new Date(updatedAt), review: inInbox },
    });
    if (count === 0) throw refusal(await this.find(db, reviewId));
  }

  /** Answers 404 for a review of another restaurant or branch, like a hidden one */
  private async find(
    db: TenantPrismaClient,
    reviewId: string,
  ): Promise<PortalReview> {
    const review = await db.review.findFirst({
      where: { id: reviewId, ...inInbox },
      select: portalReviewSelect,
    });
    if (!review) throw new NotFoundException(NOT_IN_INBOX);
    return toPortalReview(review);
  }
}

/** Why an edit or a delete matched no reply: it changed, or it is gone */
const refusal = ({ reply }: PortalReview) =>
  reply
    ? new ConflictException(REPLY_CHANGED)
    : new NotFoundException(REPLY_NOT_FOUND);

function toPortalReview({
  source,
  authorName,
  user,
  reply,
  ...review
}: PortalReviewRow): PortalReview {
  return {
    ...review,
    authorName: reviewAuthorName({
      source,
      authorName,
      firstName: user?.firstName ?? null,
      lastName: user?.lastName ?? null,
    }),
    reply: reply && toPortalReply(reply),
  };
}

const toPortalReply = (row: NonNullable<PortalReviewRow['reply']>) => ({
  ...toReviewReply(row),
  updatedAt: row.updatedAt,
});
