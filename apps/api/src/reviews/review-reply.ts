import type { Prisma } from '@repo/db';
import type { ReviewReply } from '@repo/contracts';

export const replySelect = {
  body: true,
  createdAt: true,
  author: { select: { firstName: true } },
} satisfies Prisma.ReviewReplySelect;

type ReplyRow = Prisma.ReviewReplyGetPayload<{ select: typeof replySelect }>;

export const toReviewReply = (row: ReplyRow): ReviewReply => ({
  body: row.body,
  createdAt: row.createdAt,
  authorName: row.author?.firstName ?? null,
});
