import { beirutClock } from './beirut-clock';

describe('beirutClock', () => {
  it('uses winter time (UTC+2) in December', () => {
    // Tuesday 15 Dec 2026, 10:30 UTC = 12:30 in Beirut
    expect(beirutClock(new Date('2026-12-15T10:30:00Z'))).toEqual({
      dayOfWeek: 2,
      minute: 12 * 60 + 30,
    });
  });

  it('uses summer time (UTC+3) in July', () => {
    // Wednesday 1 Jul 2026, 10:00 UTC = 13:00 in Beirut
    expect(beirutClock(new Date('2026-07-01T10:00:00Z'))).toEqual({
      dayOfWeek: 3,
      minute: 13 * 60,
    });
  });

  it('moves to the next day in Beirut before UTC does', () => {
    // Saturday 12 Dec 2026, 23:00 UTC = Sunday 01:00 in Beirut
    expect(beirutClock(new Date('2026-12-12T23:00:00Z'))).toEqual({
      dayOfWeek: 0,
      minute: 60,
    });
  });

  it('reads midnight as minute 0', () => {
    // Monday 14 Dec 2026, 00:00 in Beirut
    expect(beirutClock(new Date('2026-12-13T22:00:00Z'))).toEqual({
      dayOfWeek: 1,
      minute: 0,
    });
  });
});
