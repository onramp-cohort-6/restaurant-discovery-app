'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { MAX_PERIODS_PER_DAY, type OpeningHours } from '@repo/contracts';
import {
  DAYS,
  DEFAULT_PERIOD,
  fromClock,
  toClock,
  withTime,
} from './opening-hours';

interface HoursEditorProps {
  value: OpeningHours[];
  onChange: (value: OpeningHours[]) => void;
  // The contract's message for a period, by its index in `value`
  errorAt: (index: number) => string | undefined;
  disabled?: boolean;
}

const TIME_INPUT =
  'min-h-11 w-full min-w-0 flex-1 rounded-xl border border-line-strong bg-white px-2.5 text-[15px] sm:px-3.5 outline-none focus-visible:border-ink aria-invalid:border-terracotta disabled:bg-sand';

// "Opening hours", design Option A: a row per day, Monday first, with its
// opening periods and a Closed box. A closing time at or before the opening
// time closes after midnight.
export function HoursEditor({
  value,
  onChange,
  errorAt,
  disabled,
}: HoursEditorProps) {
  const update = (index: number, period: OpeningHours) =>
    onChange(value.map((p, i) => (i === index ? period : p)));
  const remove = (index: number) =>
    onChange(value.filter((_, i) => i !== index));

  return (
    <div className="flex flex-col gap-3">
      {DAYS.map(({ dayOfWeek, label }) => {
        // Each period with its index in `value`, where its errors point
        const periods = value
          .map((period, index) => ({ period, index }))
          .filter(({ period }) => period.dayOfWeek === dayOfWeek)
          .sort((a, b) => a.period.opensAt - b.period.opensAt);
        const closed = periods.length === 0;
        const dayId = `hours-${dayOfWeek}`;

        return (
          <div
            key={dayOfWeek}
            role="group"
            aria-labelledby={dayId}
            // On a phone the day goes above its times; below a wide screen
            // the + and Closed controls go under them
            className="grid grid-cols-1 items-start gap-x-3 gap-y-1 sm:grid-cols-[48px_minmax(0,1fr)] lg:grid-cols-[48px_minmax(0,1fr)_auto] lg:gap-y-3"
          >
            <span id={dayId} className="text-sm font-semibold sm:pt-3">
              {label}
            </span>
            <div className="flex flex-col gap-2">
              {closed && (
                <span className="flex min-h-11 items-center text-sm text-ink-muted">
                  Closed
                </span>
              )}
              {periods.map(({ period, index }, n) => {
                const error = errorAt(index);
                const errorId = `${dayId}-${n}-error`;
                return (
                  <div key={index} className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <TimeInput
                        label={`${label} opens`}
                        minutes={period.opensAt}
                        disabled={disabled}
                        errorId={error ? errorId : undefined}
                        onCommit={(minute) =>
                          update(index, withTime(period, 'opensAt', minute))
                        }
                      />
                      <span aria-hidden className="text-ink-muted">
                        –
                      </span>
                      <TimeInput
                        label={`${label} closes`}
                        minutes={period.closesAt}
                        disabled={disabled}
                        errorId={error ? errorId : undefined}
                        onCommit={(minute) =>
                          update(index, withTime(period, 'closesAt', minute))
                        }
                      />
                      {n > 0 && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => remove(index)}
                          aria-label={`Remove this ${label} period`}
                          className="inline-flex size-9 flex-none items-center justify-center rounded-full border border-line-strong hover:bg-sand"
                        >
                          <X className="size-4" aria-hidden />
                        </button>
                      )}
                    </div>
                    {period.closesAt > 1440 && (
                      <span className="text-xs text-ink-muted">
                        Closes after midnight
                      </span>
                    )}
                    {error && (
                      <span id={errorId} className="text-sm text-error">
                        {error}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex min-h-11 items-center gap-3 sm:col-start-2 lg:col-start-auto">
              {!closed && periods.length < MAX_PERIODS_PER_DAY && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    const last = periods[periods.length - 1]!.period;
                    const opensAt = Math.min(last.closesAt % 1440, 1380);
                    onChange([
                      ...value,
                      {
                        dayOfWeek,
                        opensAt,
                        closesAt: Math.min(opensAt + 60, 1439),
                      },
                    ]);
                  }}
                  aria-label={`Add a period on ${label}`}
                  title="Add a period"
                  className="inline-flex size-9 items-center justify-center rounded-full border border-line-strong hover:bg-sand"
                >
                  <Plus className="size-4" aria-hidden />
                </button>
              )}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={closed}
                  disabled={disabled}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? value.filter((p) => p.dayOfWeek !== dayOfWeek)
                        : [...value, { dayOfWeek, ...DEFAULT_PERIOD }],
                    )
                  }
                  aria-label={`Closed on ${label}`}
                  className="size-4 accent-terracotta"
                />
                Closed
              </label>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// A time input that keeps what is being typed: the browser reports no value
// until every part of the time is filled in, so only a whole time is saved,
// and leaving the field shows the saved one again
function TimeInput({
  label,
  minutes,
  disabled,
  errorId,
  onCommit,
}: {
  label: string;
  minutes: number;
  disabled?: boolean;
  errorId?: string;
  onCommit: (minute: number) => void;
}) {
  const [draft, setDraft] = useState(toClock(minutes));
  const [shown, setShown] = useState(minutes);
  if (shown !== minutes) {
    setShown(minutes);
    setDraft(toClock(minutes));
  }
  return (
    <input
      type="time"
      aria-label={label}
      value={draft}
      disabled={disabled}
      aria-invalid={!!errorId}
      aria-describedby={errorId}
      onChange={(event) => {
        setDraft(event.target.value);
        const minute = fromClock(event.target.value);
        if (minute !== null) onCommit(minute);
      }}
      onBlur={() => setDraft(toClock(minutes))}
      className={TIME_INPUT}
    />
  );
}
