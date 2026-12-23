import type { OpeningHours } from '@repo/contracts';

// Opening hours in the branch editor: minutes after midnight on the wire,
// "HH:MM" in the time inputs. A closing time at or before the opening time
// means closing after midnight, stored as closesAt above 1440.

export const DAYS = [
  { dayOfWeek: 1, label: 'Mon' },
  { dayOfWeek: 2, label: 'Tue' },
  { dayOfWeek: 3, label: 'Wed' },
  { dayOfWeek: 4, label: 'Thu' },
  { dayOfWeek: 5, label: 'Fri' },
  { dayOfWeek: 6, label: 'Sat' },
  { dayOfWeek: 0, label: 'Sun' },
] as const;

// What a day gets when it is no longer closed: the design's "12:00 – 22:00"
export const DEFAULT_PERIOD = { opensAt: 12 * 60, closesAt: 22 * 60 };

// 1410 -> "23:30"; 1560 -> "02:00"
export function toClock(minutes: number): string {
  const minute = minutes % 1440;
  const hours = Math.floor(minute / 60);
  return `${String(hours).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

// "23:30" -> 1410; null for anything else
export function fromClock(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

// The closing minute for a clock time: past midnight when it is at or before
// the opening time
export function closingMinute(opensAt: number, closesClock: number): number {
  return closesClock <= opensAt ? closesClock + 1440 : closesClock;
}

// Changes one period's opening or closing time, keeping the other clock time
export function withTime(
  period: OpeningHours,
  field: 'opensAt' | 'closesAt',
  clock: number,
): OpeningHours {
  const opensAt = field === 'opensAt' ? clock : period.opensAt;
  const closesClock = field === 'closesAt' ? clock : period.closesAt % 1440;
  return { ...period, opensAt, closesAt: closingMinute(opensAt, closesClock) };
}
