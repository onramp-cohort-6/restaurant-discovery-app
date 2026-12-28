'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { MyReview } from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { GHOST_BUTTON, PRIMARY_BUTTON } from './styles';

interface DeleteReviewDialogProps {
  review: MyReview;
  onDelete: (review: MyReview) => Promise<void>;
}

// The Delete button of a review, and the question it asks first
export function DeleteReviewDialog({
  review,
  onDelete,
}: DeleteReviewDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  // A diner can have several reviews of one place: the date says which one
  const writtenOn = formatDate(review.createdAt);

  const confirm = async () => {
    setIsDeleting(true);
    try {
      await onDelete(review);
      toast.success('Your review is deleted.');
      setIsOpen(false);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Something went wrong. Please try again.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !isDeleting && setIsOpen(open)}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`Delete your review of ${review.branch.name} from ${writtenOn}`}
          className="inline-flex min-h-10 items-center rounded-full px-3 text-[15px] first:-ml-3 font-semibold text-terracotta-dark outline-none hover:text-terracotta focus-visible:ring-[3px] focus-visible:ring-terracotta/40"
        >
          Delete
        </button>
      </DialogTrigger>
      <DialogContent className="gap-6 rounded-[24px] border-line bg-white p-7 text-ink">
        <DialogHeader>
          <DialogTitle className="pr-6 font-display text-2xl leading-tight font-bold tracking-[-0.02em]">
            Delete your review of {review.branch.name}?
          </DialogTitle>
          <DialogDescription className="text-[15px] leading-normal text-ink-muted">
            You wrote it on {writtenOn}. You can’t undo this, and deleting it
            doesn’t reset the limit of one review of the same place every 7
            days.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <button
              type="button"
              disabled={isDeleting}
              className={GHOST_BUTTON}
            >
              Keep it
            </button>
          </DialogClose>
          <button
            type="button"
            onClick={confirm}
            disabled={isDeleting}
            className={PRIMARY_BUTTON}
          >
            {isDeleting && (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            )}
            Delete review
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
