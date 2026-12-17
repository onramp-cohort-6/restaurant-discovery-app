import type { OpeningHours } from '@repo/contracts';
import type { BeirutClock } from './beirut-clock';

// "Open now" for one branch whose hours are already loaded. Same rule as the
// SQL in branch-search.query.ts: today's rows open now, plus yesterday's rows
// that run past midnight (Saturday 18:00-02:00 is open on Sunday at 01:00).
// Returns the closing time (0-1439) or null when closed. When two periods
// overlap, the later closing time wins.
export function openUntil(
  hours: OpeningHours[],
  clock: BeirutClock,
): number | null {
  const { dayOfWeek: today, minute } = clock;
  const yesterday = (today + 6) % 7;

  let closesAt: number | null = null;
  for (const row of hours) {
    let closes: number | null = null;
    if (
      row.dayOfWeek === today &&
      row.opensAt <= minute &&
      row.closesAt > minute
    ) {
      closes = row.closesAt;
    } else if (row.dayOfWeek === yesterday && row.closesAt > minute + 1440) {
      closes = row.closesAt - 1440; // On today's scale
    }
    if (closes !== null && (closesAt === null || closes > closesAt)) {
      closesAt = closes;
    }
  }
  return closesAt === null ? null : closesAt % 1440;
}
