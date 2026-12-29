import type { MyReview } from '@repo/contracts';
import { SCORES } from './scores';

type Scores = Pick<MyReview, (typeof SCORES)[number]['field']>;

// The optional ratings a diner gave: "Food 5", "Quiet 2"
export function ScoreChips({ review }: { review: Scores }) {
  const scores = SCORES.filter(({ field }) => review[field] !== null);
  if (scores.length === 0) return null;

  return (
    <ul aria-label="Scores" className="flex flex-wrap gap-1.5">
      {scores.map(({ field, label }) => (
        <li
          key={field}
          className="inline-flex h-[26px] items-center rounded-full bg-sand px-2.5 text-[13px] font-medium whitespace-nowrap text-[#4a3e35]"
        >
          {label} {review[field]}
        </li>
      ))}
    </ul>
  );
}
