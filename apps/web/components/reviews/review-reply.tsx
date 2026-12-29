import type { ReviewReply } from '@repo/contracts';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

// The restaurant's reply under a review: the same box on the branch page, in
// My reviews and in the owner portal
export function ReviewReplyBox({
  reply,
  className,
}: {
  reply: ReviewReply;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1.5 rounded-[14px] bg-[#F6F1EA] px-4 py-3.5 text-sm leading-normal',
        className,
      )}
    >
      <span className="text-[13px] font-semibold">
        Reply from {reply.authorName ?? 'the restaurant'} ·{' '}
        {formatDate(reply.createdAt)}
      </span>
      <span className="wrap-anywhere whitespace-pre-line">{reply.body}</span>
    </div>
  );
}
