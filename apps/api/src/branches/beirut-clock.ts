// Opening hours are stored in Lebanon's local time, so "open now" needs the
// day and time in Beirut, whatever the server's own timezone. Intl applies
// Lebanon's summer time (UTC+3) and winter time (UTC+2).
export const RESTAURANT_TIME_ZONE = 'Asia/Beirut';

export interface BeirutClock {
  dayOfWeek: number; // 0 = Sunday, as in OpeningHours.dayOfWeek
  minute: number; // Minutes after midnight, 0-1439
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: RESTAURANT_TIME_ZONE,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function beirutClock(date: Date): BeirutClock {
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return {
    dayOfWeek: WEEKDAYS.indexOf(parts.weekday ?? ''),
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

const monthFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: RESTAURANT_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
});

/**
 * The first day of the date's month in Beirut, as a `@db.Date` column such as
 * `BranchInsight.periodStart` holds it: midnight UTC.
 */
export function beirutMonthStart(date: Date): Date {
  const parts = Object.fromEntries(
    monthFormatter.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, 1));
}
