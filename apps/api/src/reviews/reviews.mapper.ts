import type { Prisma } from '@repo/db';
import type { MyReview } from '@repo/contracts';
import { replySelect, toReviewReply } from './review-reply';

export const myReviewSelect = {
  id: true,
  branch: {
    select: { id: true, name: true, restaurantId: true, archivedAt: true },
  },
  rating: true,
  foodRating: true,
  serviceRating: true,
  valueRating: true,
  quietRating: true,
  body: true,
  hiddenAt: true,
  createdAt: true,
  editedAt: true,
  reply: { select: replySelect },
} satisfies Prisma.ReviewSelect;

type MyReviewRow = Prisma.ReviewGetPayload<{ select: typeof myReviewSelect }>;

export function toMyReview(row: MyReviewRow): MyReview {
  return {
    id: row.id,
    branch: {
      id: row.branch.id,
      name: row.branch.name,
      restaurantId: row.branch.restaurantId,
      archived: row.branch.archivedAt !== null,
    },
    rating: row.rating,
    foodRating: row.foodRating,
    serviceRating: row.serviceRating,
    valueRating: row.valueRating,
    quietRating: row.quietRating,
    body: row.body,
    hidden: row.hiddenAt !== null,
    createdAt: row.createdAt,
    editedAt: row.editedAt,
    reply: row.reply && toReviewReply(row.reply),
  };
}
