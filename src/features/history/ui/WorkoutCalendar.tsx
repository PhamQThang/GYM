import { useRef, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatVietnamDate } from '../../tracker/model/analytics';
import type { getWorkoutCalendarMonth } from '../model/workout-calendar';

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const daySteps: Partial<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7
};
const monthButtonClass =
  'grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-app-bg hover:bg-card-hover focus-visible:outline-2 focus-visible:outline-primary';

interface WorkoutCalendarProps {
  month: ReturnType<typeof getWorkoutCalendarMonth>;
  monthKey: string;
  selectedDateKey: string;
  todayDateKey: string;
  onChangeMonth: (months: number) => void;
  onSelectDate: (dateKey: string) => void;
}

export default function WorkoutCalendar({
  month,
  monthKey,
  selectedDateKey,
  todayDateKey,
  onChangeMonth,
  onSelectDate
}: WorkoutCalendarProps) {
  const dayButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const [year, monthNumber] = monthKey.split('-');

  const moveDay = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = daySteps[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const nextIndex = index + step;
    const nextDay = month.days[nextIndex];
    if (nextDay) {
      onSelectDate(nextDay.dateKey);
      dayButtons.current[nextIndex]?.focus();
    }
  };

  return (
    <section
      aria-label="Lịch tập theo tháng"
      className="rounded-2xl border border-border bg-panel-bg p-3 sm:p-5"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Tháng trước"
          className={monthButtonClass}
          onClick={() => onChangeMonth(-1)}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 text-center" aria-live="polite">
          <h2 className="text-base font-bold sm:text-lg">
            Tháng {Number(monthNumber)} năm {year}
          </h2>
          <p className="text-xs text-text-muted">
            {month.totalSessions} buổi tập trong tháng
          </p>
        </div>
        <button
          type="button"
          aria-label="Tháng sau"
          className={monthButtonClass}
          onClick={() => onChangeMonth(1)}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>

      <div
        className="grid grid-cols-7 gap-1"
        aria-label="Ngày trong tháng"
        role="group"
      >
        {weekdays.map((weekday) => (
          <span
            key={weekday}
            className="pb-1 text-center text-xs font-semibold text-text-muted"
            aria-hidden="true"
          >
            {weekday}
          </span>
        ))}
        {Array.from({ length: month.leadingDays }, (_, index) => (
          <span key={index} aria-hidden="true" />
        ))}
        {month.days.map(({ dateKey, entries, hasUnfinishedWorkout }, index) => {
          const selected = dateKey === selectedDateKey;
          const label = [
            formatVietnamDate(dateKey),
            entries.length + ' buổi tập',
            ...(hasUnfinishedWorkout ? ['có buổi chưa hoàn thành'] : [])
          ].join(', ');

          return (
            <button
              key={dateKey}
              ref={(button) => {
                dayButtons.current[index] = button;
              }}
              type="button"
              aria-label={label}
              aria-pressed={selected}
              aria-current={dateKey === todayDateKey ? 'date' : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelectDate(dateKey)}
              onKeyDown={(event) => moveDay(event, index)}
              className={`relative flex min-h-12 flex-col items-center justify-center rounded-lg border leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${selected ? 'border-primary bg-primary text-on-primary' : 'border-border bg-app-bg hover:bg-card-hover'}`}
            >
              <span className="text-sm font-semibold">{index + 1}</span>
              <span
                className={`text-[10px] ${selected ? '' : 'text-text-muted'}`}
              >
                {entries.length} buổi
              </span>
              {hasUnfinishedWorkout && (
                <span
                  className="absolute right-0.5 top-0.5 size-1.5 rounded-full bg-amber-500 sm:right-1 sm:top-1"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {month.days.some((day) => day.hasUnfinishedWorkout) && (
        <p className="mt-3 flex items-center gap-2 text-xs text-text-muted">
          <span
            className="size-2 rounded-full bg-amber-500"
            aria-hidden="true"
          />
          Có buổi chưa hoàn thành
        </p>
      )}
    </section>
  );
}
