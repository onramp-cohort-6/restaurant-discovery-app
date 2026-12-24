'use client';

import { useState } from 'react';
import { Controller, useController, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  REVIEW_BODY_MAX_LENGTH,
  reviewCreateRequestSchema,
  type MyReview,
  type ReviewCreateRequest,
} from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { OverallRatingInput, ScoreInput } from './rating-input';
import { SCORES } from './scores';
import { GHOST_BUTTON, PRIMARY_BUTTON } from './styles';

interface ReviewFormProps {
  review?: MyReview; // Set when editing
  note?: string; // Shown under the text
  onSave: (review: ReviewCreateRequest) => Promise<void>;
  onCancel: () => void;
}

// Writes a review, or edits one, as in design Option A ("Write a review"). It
// always sends the whole review, so a score cleared here is cleared on the
// server.
export function ReviewForm({
  review,
  note,
  onSave,
  onCancel,
}: ReviewFormProps) {
  const [isSaving, setIsSaving] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<ReviewCreateRequest>({
    resolver: zodResolver(reviewCreateRequestSchema),
    defaultValues: {
      rating: review?.rating,
      foodRating: review?.foodRating ?? null,
      serviceRating: review?.serviceRating ?? null,
      valueRating: review?.valueRating ?? null,
      quietRating: review?.quietRating ?? null,
      body: review?.body ?? '',
    },
  });
  // Registered before the text, so an empty form focuses the rating first
  const { field: rating } = useController({ control, name: 'rating' });
  const length = useWatch({ control, name: 'body' }).trim().length;

  const save = async (values: ReviewCreateRequest) => {
    setIsSaving(true);
    try {
      // Then the page moves on, so the button stays off: a second click would
      // only be refused
      await onSave(values);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Something went wrong. Please try again.',
      );
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit(save)}
      noValidate
      className="flex flex-col gap-7"
    >
      <OverallRatingInput
        value={rating.value}
        onChange={rating.onChange}
        inputRef={rating.ref}
        error={errors.rating?.message}
      />

      <fieldset className="flex flex-col gap-3.5">
        <legend className="mb-3.5 text-[13px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
          Break it down{' '}
          <span className="font-medium tracking-normal normal-case">
            (optional: Food, Service, Value and Quiet feed the scores on the
            branch page)
          </span>
        </legend>
        {SCORES.map((score) => (
          <Controller
            key={score.field}
            control={control}
            name={score.field}
            render={({ field }) => (
              <ScoreInput
                label={score.label}
                hint={'hint' in score ? score.hint : undefined}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        ))}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor="review-body" className="text-sm font-semibold">
          Your review
        </label>
        <textarea
          id="review-body"
          placeholder="What did you order? Would you come back?"
          aria-required
          aria-invalid={errors.body ? true : undefined}
          aria-describedby="review-body-help review-body-count"
          className="min-h-[180px] resize-y rounded-xl border border-line-strong bg-white p-3.5 text-base leading-normal outline-none placeholder:text-[#7a6a5e] focus-visible:border-ink focus-visible:ring-[3px] focus-visible:ring-terracotta/15 aria-invalid:border-error"
          {...register('body')}
        />
        <div className="flex justify-between gap-4 text-[13px] text-ink-muted">
          <p
            id="review-body-help"
            className={cn(errors.body && 'font-medium text-error')}
          >
            {errors.body?.message ?? note}
          </p>
          <p
            id="review-body-count"
            className={cn(
              'flex-none',
              length > REVIEW_BODY_MAX_LENGTH && 'font-semibold text-error',
            )}
          >
            {length.toLocaleString('en-US')} /{' '}
            {REVIEW_BODY_MAX_LENGTH.toLocaleString('en-US')}
            <span className="sr-only"> characters</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className={GHOST_BUTTON}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSaving || (review !== undefined && !isDirty)}
          className={PRIMARY_BUTTON}
        >
          {isSaving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {review ? 'Save changes' : 'Post review'}
        </button>
      </div>
    </form>
  );
}
