import { beirutClock, beirutMonthStart } from './beirut-clock';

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

describe('beirutMonthStart', () => {
  it.each([
    ['mid-month', '2026-12-19T12:00:00Z', '2026-12-01'],
    // 30 Nov, 22:30 UTC = 1 Dec, 00:30 in Beirut (winter, UTC+2)
    [
      'just into the next month in Beirut',
      '2026-11-30T22:30:00Z',
      '2026-12-01',
    ],
    [
      'still the last evening of the month',
      '2026-11-30T21:30:00Z',
      '2026-11-01',
    ],
    // 30 Jun, 21:30 UTC = 1 Jul, 00:30 in Beirut (summer, UTC+3)
    ['the same in summer time', '2026-06-30T21:30:00Z', '2026-07-01'],
    ['new year in Beirut', '2026-12-31T22:30:00Z', '2027-01-01'],
  ])('%s', (_name, date, start) => {
    expect(beirutMonthStart(new Date(date))).toEqual(new Date(start));
  });
});
