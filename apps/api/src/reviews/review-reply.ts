import type { Prisma } from '@repo/db';
import type { ReviewReply } from '@repo/contracts';
import { replyAuthorName } from '../branches/review-author';

export const replySelect = {
  body: true,
  createdAt: true,
  author: { select: { name: true } },
} satisfies Prisma.ReviewReplySelect;

type ReplyRow = Prisma.ReviewReplyGetPayload<{ select: typeof replySelect }>;

export const toReviewReply = (row: ReplyRow): ReviewReply => ({
  body: row.body,
  createdAt: row.createdAt,
  authorName: replyAuthorName(row.author?.name ?? null),
});
