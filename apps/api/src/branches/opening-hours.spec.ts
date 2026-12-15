import type { OpeningHours } from '@repo/contracts';
import { openUntil } from './opening-hours';

const SUNDAY = 0;
const MONDAY = 1;
const SATURDAY = 6;

const daily = (opensAt: number, closesAt: number): OpeningHours[] =>
  [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, opensAt, closesAt }));

describe('openUntil', () => {
  it('returns the closing time during opening hours', () => {
    expect(
      openUntil(daily(720, 1380), { dayOfWeek: MONDAY, minute: 780 }),
    ).toBe(1380);
  });

  it('is null before opening, at closing time and on a day with no hours', () => {
    const hours = daily(720, 1380);
    expect(openUntil(hours, { dayOfWeek: MONDAY, minute: 719 })).toBeNull();
    expect(openUntil(hours, { dayOfWeek: MONDAY, minute: 1380 })).toBeNull();
    const closedMonday = hours.filter((h) => h.dayOfWeek !== MONDAY);
    expect(
      openUntil(closedMonday, { dayOfWeek: MONDAY, minute: 780 }),
    ).toBeNull();
  });

  it('is null between lunch and dinner', () => {
    const hours = [
      { dayOfWeek: MONDAY, opensAt: 720, closesAt: 930 },
      { dayOfWeek: MONDAY, opensAt: 1140, closesAt: 1410 },
    ];
    expect(openUntil(hours, { dayOfWeek: MONDAY, minute: 960 })).toBeNull();
    expect(openUntil(hours, { dayOfWeek: MONDAY, minute: 1200 })).toBe(1410);
  });

  it("keeps yesterday's late opening past midnight, on today's scale", () => {
    // Saturday 18:00-02:00, checked on Sunday at 01:00
    const hours = [{ dayOfWeek: SATURDAY, opensAt: 1080, closesAt: 1560 }];
    expect(openUntil(hours, { dayOfWeek: SUNDAY, minute: 60 })).toBe(120);
    expect(openUntil(hours, { dayOfWeek: SUNDAY, minute: 120 })).toBeNull();
  });

  it('shows a closing time after midnight as the time of day', () => {
    const hours = [{ dayOfWeek: MONDAY, opensAt: 1080, closesAt: 1560 }];
    expect(openUntil(hours, { dayOfWeek: MONDAY, minute: 1200 })).toBe(120);
  });

  it('takes the later closing time when periods overlap', () => {
    const hours = [
      { dayOfWeek: SUNDAY, opensAt: 1080, closesAt: 1500 }, // Until 01:00
      { dayOfWeek: MONDAY, opensAt: 0, closesAt: 180 }, // Until 03:00
    ];
    expect(openUntil(hours, { dayOfWeek: MONDAY, minute: 30 })).toBe(180);
  });
});
