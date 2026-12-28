'use client';

import { useId, type Ref } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { RatingBadge } from './rating-badge';

// Both inputs are real radio buttons drawn as numbers, so the arrow keys and
// screen readers work as they do on any radio group

const RATINGS = [
  { value: 1, word: 'Not good' },
  { value: 2, word: 'Could be better' },
  { value: 3, word: 'Fine' },
  { value: 4, word: 'Really good' },
  { value: 5, word: 'Loved it' },
];

interface OverallRatingInputProps {
  value: number | undefined;
  onChange: (value: number) => void;
  error?: string;
  inputRef?: Ref<HTMLInputElement>; // Focused when the form finds an error
}

export function OverallRatingInput({
  value,
  onChange,
  error,
  inputRef,
}: OverallRatingInputProps) {
  const id = useId();
  const chosen = RATINGS.find((rating) => rating.value === value);

  return (
    <div
      role="radiogroup"
      aria-labelledby={`${id}-label`}
      aria-describedby={error ? `${id}-error` : undefined}
      aria-required
      aria-invalid={error ? true : undefined}
      className={cn(
        'flex flex-col gap-3.5 rounded-[20px] border-2 bg-white p-[22px]',
        error ? 'border-error' : 'border-ink',
      )}
    >
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span id={`${id}-label`} className="text-lg font-bold">
          Overall{' '}
          <span className="text-sm font-medium text-ink-muted">(required)</span>
        </span>
        {chosen && (
          <RatingBadge aria-hidden className="h-8 text-base">
            {chosen.value} · {chosen.word}
          </RatingBadge>
        )}
      </div>
      <div className="grid grid-cols-5 gap-2">
        {RATINGS.map((rating) => (
          <label key={rating.value} className="relative cursor-pointer">
            <input
              ref={rating.value === 1 ? inputRef : undefined}
              type="radio"
              name={id}
              value={rating.value}
              checked={rating.value === value}
              onChange={() => onChange(rating.value)}
              aria-label={`${rating.value} out of 5, ${rating.word}`}
              className="peer sr-only"
            />
            <span
              className={cn(
                'flex min-h-14 items-center justify-center rounded-full border text-xl font-bold peer-focus-visible:ring-[3px] peer-focus-visible:ring-terracotta/40',
                value !== undefined && rating.value <= value
                  ? 'border-ink bg-ink text-white'
                  : 'border-line-strong bg-white hover:border-ink',
              )}
            >
              {rating.value}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}

interface ScoreInputProps {
  label: string;
  hint?: string;
  value: number | null | undefined;
  onChange: (value: number | null) => void;
}

// Food, Service, Value or Quiet. Optional, so a choice can be cleared again.
export function ScoreInput({ label, hint, value, onChange }: ScoreInputProps) {
  const id = useId();

  return (
    <div
      role="radiogroup"
      aria-labelledby={`${id}-label`}
      className="flex flex-wrap items-center gap-1.5 sm:gap-3"
    >
      <span
        id={`${id}-label`}
        className="w-20 leading-tight font-bold sm:w-[90px]"
      >
        {label}
        {hint && (
          <span className="block text-xs font-normal text-ink-muted">
            {hint}
          </span>
        )}
      </span>
      <span className="inline-flex rounded-full bg-[#efe8de] p-1">
        {RATINGS.map((rating) => (
          <label key={rating.value} className="relative cursor-pointer">
            <input
              type="radio"
              name={id}
              value={rating.value}
              checked={rating.value === value}
              onChange={() => onChange(rating.value)}
              aria-label={`${rating.value} out of 5`}
              className="peer sr-only"
            />
            <span className="flex min-h-9 min-w-10 items-center justify-center rounded-full text-sm font-semibold text-ink-muted peer-checked:bg-white peer-checked:text-ink peer-checked:shadow-[0_1px_3px_rgba(35,26,20,0.12)] peer-focus-visible:ring-[3px] peer-focus-visible:ring-terracotta/40 hover:text-ink sm:min-w-11">
              {rating.value}
            </span>
          </label>
        ))}
      </span>
      {value != null && (
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={`Clear the ${label} rating`}
          title="Clear"
          className="inline-flex size-7 items-center justify-center rounded-full text-ink-muted hover:bg-sand hover:text-ink"
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
