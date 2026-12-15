import type { OpeningHours } from '@repo/contracts';
import { formatHoursRange } from '@/lib/format';
import { cn } from '@/lib/utils';

// Listed Monday first, as diners read a week; dayOfWeek 0 is Sunday
const WEEK = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [0, 'Sun'],
] as const;

interface OpeningHoursListProps {
  hours: OpeningHours[];
  today: number; // In Beirut, 0 = Sunday
}

export function OpeningHoursList({ hours, today }: OpeningHoursListProps) {
  return (
    <dl aria-label="Opening hours" className="flex flex-col gap-2.5 text-sm">
      {WEEK.map(([day, label]) => {
        const periods = hours.filter((period) => period.dayOfWeek === day);
        const isToday = day === today;
        return (
          <div
            key={day}
            className={cn(
              'flex justify-between gap-3 leading-tight',
              isToday ? 'font-semibold text-ink' : 'text-ink-muted',
            )}
          >
            <dt className="whitespace-nowrap">
              {label}
              {isToday && ' (today)'}
            </dt>
            {/* A day with lunch and dinner lists each period on its own
                line, kept close so they read as one day */}
            <dd className="flex flex-col items-end leading-tight">
              {periods.length
                ? periods.map((period) => (
                    <span
                      key={`${period.opensAt}-${period.closesAt}`}
                      className="whitespace-nowrap"
                    >
                      {formatHoursRange(period.opensAt, period.closesAt)}
                    </span>
                  ))
                : 'Closed'}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
