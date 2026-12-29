'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  portalReviewReplyRequestSchema,
  type PortalReviewReplyRequest,
} from '@repo/contracts';
import { cn } from '@/lib/utils';
import { describedBy, errorId } from '@/components/claims/claim-ui';
import { toast } from './portal-toast';
import {
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  Spinner,
  errorMessage,
} from './portal-ui';

interface ReplyFormProps {
  reviewId: string;
  author: string;
  text: string; // The reply to edit, or an unfinished one
  isEdit?: boolean;
  onSave: (reply: PortalReviewReplyRequest) => Promise<void>;
  onType?: (text: string) => void;
  onCancel?: () => void;
}

// The design's reply box, without the suggested text: "Suggest another" and
// its draft come with suggested replies (Dev 2, M3)
export function ReplyForm({
  reviewId,
  author,
  text,
  isEdit = false,
  onSave,
  onType,
  onCancel,
}: ReplyFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<PortalReviewReplyRequest>({
    resolver: zodResolver(portalReviewReplyRequestSchema),
    defaultValues: { body: text },
  });
  const field = `reply-${reviewId}`;

  const save = async (reply: PortalReviewReplyRequest) => {
    try {
      await onSave(reply);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <form
      onSubmit={handleSubmit(save)}
      noValidate
      className="flex flex-col gap-2.5 rounded-[14px] border border-dashed border-[#E2C99A] bg-cream-deep px-4 py-3.5"
    >
      <label htmlFor={field} className="text-sm font-semibold">
        Your reply<span className="sr-only"> to {author}</span>
      </label>
      <textarea
        id={field}
        autoFocus={isEdit}
        aria-required
        aria-invalid={errors.body ? true : undefined}
        aria-describedby={describedBy(field, errors.body)}
        className="min-h-24 resize-y rounded-xl border border-line-strong bg-white p-3.5 text-base leading-normal outline-none focus-visible:border-ink focus-visible:ring-[3px] focus-visible:ring-terracotta/15 aria-invalid:border-error"
        {...register('body', {
          onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) =>
            onType?.(event.target.value),
        })}
      />
      {errors.body && (
        <p id={errorId(field)} className="text-sm text-error">
          {errors.body.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={isSubmitting || (isEdit && !isDirty)}
          className={cn(PRIMARY_BUTTON, 'min-h-10')}
        >
          <Spinner show={isSubmitting} />
          {isEdit ? 'Save changes' : 'Post reply'}
        </button>
        {onCancel && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className={cn(SECONDARY_BUTTON, 'min-h-10')}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
