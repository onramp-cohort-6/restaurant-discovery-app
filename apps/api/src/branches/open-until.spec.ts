import { openUntil } from './open-until';

const SUNDAY = 0;
const MONDAY = 1;
const SATURDAY = 6;

describe('openUntil', () => {
  const standard = [{ dayOfWeek: SUNDAY, opensAt: 720, closesAt: 1380 }];
  const lunchDinner = [
    { dayOfWeek: SUNDAY, opensAt: 720, closesAt: 930 },
    { dayOfWeek: SUNDAY, opensAt: 1140, closesAt: 1410 },
  ];
  const late = [{ dayOfWeek: SATURDAY, opensAt: 1080, closesAt: 1560 }];

  it('returns the closing time of the period open now', () => {
    expect(openUntil(standard, { dayOfWeek: SUNDAY, minute: 800 })).toBe(1380);
  });

  it('opens on the minute and closes on the minute', () => {
    expect(openUntil(standard, { dayOfWeek: SUNDAY, minute: 720 })).toBe(1380);
    expect(openUntil(standard, { dayOfWeek: SUNDAY, minute: 1380 })).toBeNull();
  });

  it('is closed between lunch and dinner', () => {
    expect(openUntil(lunchDinner, { dayOfWeek: SUNDAY, minute: 1000 })).toBe(
      null,
    );
    expect(openUntil(lunchDinner, { dayOfWeek: SUNDAY, minute: 1200 })).toBe(
      1410,
    );
  });

  it('is closed on a day with no rows', () => {
    expect(openUntil(standard, { dayOfWeek: MONDAY, minute: 800 })).toBeNull();
  });

  it("counts yesterday's period that runs past midnight", () => {
    expect(openUntil(late, { dayOfWeek: SUNDAY, minute: 60 })).toBe(120);
    expect(openUntil(late, { dayOfWeek: SUNDAY, minute: 120 })).toBeNull();
  });

  it('returns closing after midnight on its own day as a time of day', () => {
    expect(openUntil(late, { dayOfWeek: SATURDAY, minute: 1200 })).toBe(120);
  });

  it('shows midnight as 0', () => {
    const toMidnight = [{ dayOfWeek: SUNDAY, opensAt: 720, closesAt: 1440 }];
    expect(openUntil(toMidnight, { dayOfWeek: SUNDAY, minute: 800 })).toBe(0);
  });

  it('takes the later closing time when periods overlap', () => {
    const overlapping = [
      { dayOfWeek: SATURDAY, opensAt: 1080, closesAt: 1500 }, // to 01:00
      { dayOfWeek: SUNDAY, opensAt: 0, closesAt: 180 }, // 00:00-03:00
    ];
    expect(openUntil(overlapping, { dayOfWeek: SUNDAY, minute: 30 })).toBe(180);
  });
});
