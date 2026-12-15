import type { OpeningHours } from '@repo/contracts';
import type { BeirutClock } from './beirut-clock';

// When a branch closes, if it is open at `clock`: minutes after midnight
// (0-1439), or null when it is closed. The same rule as "open now" in
// branch-search.query.ts, for pages that show one restaurant's branches
// rather than filter all of them: today's periods that have started, plus
// yesterday's periods that run past midnight (Saturday 18:00-02:00 is open on
// Sunday at 01:00). When two periods overlap, the later closing time wins.
export function openUntil(
  hours: readonly OpeningHours[],
  clock: BeirutClock,
): number | null {
  const { dayOfWeek: today, minute } = clock;
  const yesterday = (today + 6) % 7;
  let closesAt: number | null = null;

  for (const period of hours) {
    let closes: number | null = null;
    if (
      period.dayOfWeek === today &&
      period.opensAt <= minute &&
      period.closesAt > minute
    ) {
      closes = period.closesAt;
    } else if (
      period.dayOfWeek === yesterday &&
      period.closesAt > minute + 1440
    ) {
      closes = period.closesAt - 1440; // On today's scale: 1560 becomes 120
    }
    if (closes !== null && (closesAt === null || closes > closesAt)) {
      closesAt = closes;
    }
  }
  return closesAt === null ? null : closesAt % 1440;
}
