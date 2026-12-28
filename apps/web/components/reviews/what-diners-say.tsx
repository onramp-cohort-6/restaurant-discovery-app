import type { BranchScores } from '@repo/contracts';
import { cn } from '@/lib/utils';
import { SCORES } from './scores';

const LOW_SCORE = 3; // Highlighted below this

// The branch page's "What diners say" card, as in design Option A: the Food,
// Service, Value and Quiet scores, each with its number of ratings. The API
// leaves a score out below 5; with none there is nothing to show yet.
export function WhatDinersSay({ scores }: { scores: BranchScores }) {
  const shown = SCORES.flatMap(({ key, label }) => {
    const score = scores[key];
    return score ? [{ key, label, ...score }] : [];
  });
  if (shown.length === 0) return null;

  return (
    <section
      aria-labelledby="diners-say-heading"
      className="flex flex-col gap-5 rounded-[20px] border border-[#f0e2cb] bg-cream-deep p-5 sm:p-7"
    >
      <h2
        id="diners-say-heading"
        className="font-display text-2xl leading-tight font-bold tracking-[-0.02em]"
      >
        What diners say
      </h2>
      {/* The review summary goes here (Review summaries, M2) */}
      <dl
        aria-label="Scores out of 5"
        className="grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-2.5 rounded-2xl bg-white px-5 py-[18px] text-[15px] font-semibold"
      >
        {shown.map(({ key, label, average, count }) => (
          <div
            key={key}
            className="col-span-3 grid grid-cols-subgrid items-center"
          >
            <dt className="sm:w-[90px]">{label}</dt>
            <dd className="col-span-2 grid grid-cols-subgrid items-center">
              <span
                aria-hidden
                className="block h-2.5 overflow-hidden rounded-full bg-sand"
              >
                <span
                  className={cn(
                    'block h-full rounded-full',
                    average < LOW_SCORE ? 'bg-terracotta-dark' : 'bg-olive',
                  )}
                  style={{ width: `${(average / 5) * 100}%` }}
                />
              </span>
              <span className="text-right font-bold">
                {average.toFixed(1)}{' '}
                <span className="text-[13px] font-normal text-ink-muted">
                  ({count}
                  <span className="sr-only"> ratings</span>)
                </span>
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
