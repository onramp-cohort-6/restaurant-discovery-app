import { z } from 'zod';
import { openingHoursSchema } from '../branches/branch-detail.response';

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
export const MAX_PERIODS_PER_DAY = 3;

type Period = z.infer<typeof openingHoursSchema>;

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/**
 * What is wrong with a week of opening periods, or null when nothing is:
 * a period that closes before it opens or lasts more than a day, more than
 * MAX_PERIODS_PER_DAY periods on a day, or two periods that overlap (a period
 * past midnight runs into the next day, and Saturday's into Sunday's).
 */
export function openingHoursProblem(
  periods: readonly Period[],
): { index: number; message: string } | null {
  const perDay = new Map<number, number>();
  for (const [index, { dayOfWeek, opensAt, closesAt }] of periods.entries()) {
    if (closesAt <= opensAt) {
      return { index, message: 'Closing time must be after opening time' };
    }
    if (closesAt - opensAt > MINUTES_PER_DAY) {
      return { index, message: 'A period can last at most 24 hours' };
    }
    const count = (perDay.get(dayOfWeek) ?? 0) + 1;
    if (count > MAX_PERIODS_PER_DAY) {
      return {
        index,
        message: `At most ${MAX_PERIODS_PER_DAY} periods on ${DAY_NAMES[dayOfWeek]}`,
      };
    }
    perDay.set(dayOfWeek, count);
  }

  // Each period as minutes since Sunday midnight
  const spans = periods.map(({ dayOfWeek, opensAt, closesAt }) => ({
    start: dayOfWeek * MINUTES_PER_DAY + opensAt,
    end: dayOfWeek * MINUTES_PER_DAY + closesAt,
  }));
  for (let i = 0; i < spans.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = spans[i]!;
      const b = spans[j]!;
      // Shifted a week either way: Saturday past midnight meets Sunday
      const overlaps = [-MINUTES_PER_WEEK, 0, MINUTES_PER_WEEK].some(
        (shift) => a.start < b.end + shift && b.start + shift < a.end,
      );
      if (overlaps) {
        const day = DAY_NAMES[periods[i]!.dayOfWeek];
        return { index: i, message: `This period on ${day} overlaps another` };
      }
    }
  }
  return null;
}

// A branch's whole week of opening periods, replacing the old one. A day with
// no period is closed.
export const portalOpeningHoursSchema = z
  .array(openingHoursSchema)
  .max(7 * MAX_PERIODS_PER_DAY)
  .superRefine((periods, ctx) => {
    const problem = openingHoursProblem(periods);
    if (problem) {
      ctx.addIssue({
        code: 'custom',
        message: problem.message,
        path: [problem.index],
      });
    }
  });
