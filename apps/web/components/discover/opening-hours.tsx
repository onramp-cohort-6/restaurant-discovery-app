import type { OpeningHours as OpeningHoursRow } from '@repo/contracts';
import { cn } from '@/lib/utils';
import { formatHoursRange } from '@/lib/format';

// Monday first, as in the design
const WEEK = [
  { day: 1, name: 'Mon' },
  { day: 2, name: 'Tue' },
  { day: 3, name: 'Wed' },
  { day: 4, name: 'Thu' },
  { day: 5, name: 'Fri' },
  { day: 6, name: 'Sat' },
  { day: 0, name: 'Sun' },
];

interface OpeningHoursProps {
  hours: OpeningHoursRow[];
  today: number; // 0 = Sunday, in Beirut
}

// The week's hours, one line per day, today in bold. A day can have several
// periods (lunch and dinner) or none (closed).
export function OpeningHours({ hours, today }: OpeningHoursProps) {
  if (hours.length === 0) {
    return <p className="text-sm text-ink-muted">Hours not listed yet.</p>;
  }

  return (
    <dl aria-label="Opening hours" className="flex flex-col gap-0.5 text-sm">
      {WEEK.map(({ day, name }) => {
        const periods = hours.filter((row) => row.dayOfWeek === day);
        const isToday = day === today;
        return (
          <div
            key={day}
            className={cn(
              'flex justify-between gap-4 py-[5px]',
              isToday ? 'font-bold text-ink' : 'text-ink-muted',
            )}
          >
            <dt>
              {name}
              {isToday && ' (today)'}
            </dt>
            <dd className="text-right">
              {periods.length === 0
                ? 'Closed'
                : periods.map((row) => (
                    <span
                      key={`${row.opensAt}-${row.closesAt}`}
                      className="block"
                    >
                      {formatHoursRange(row.opensAt, row.closesAt)}
                    </span>
                  ))}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
