import type { ReactNode } from 'react';
import { Play } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { WORKOUT_TABS } from '../../../shared/routing/navigation';
import type {
  WorkoutDay,
  WorkoutScheduleMode
} from '../../tracker/model/types';
import { WORKOUT_WEEKDAYS } from '../model/workout-plans';
import { WorkoutPage } from './WorkoutPage';

export default function Workout({ children }: { children: ReactNode }) {
  return (
    <WorkoutPage>
      <nav
        aria-label="Menu tập luyện"
        className="grid w-full grid-cols-3 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-panel-bg)] p-1 sm:w-fit"
      >
        {WORKOUT_TABS.map(({ id, path, label }) => (
          <NavLink
            key={id}
            to={path}
            end
            className={({ isActive }) =>
              `rounded-lg border px-2 py-2.5 text-center text-sm font-semibold transition-colors sm:px-6 ${
                isActive
                  ? 'border-[var(--color-primary)]/25 bg-[var(--color-primary)]/12 text-[var(--color-primary)]'
                  : 'border-transparent text-[var(--color-text-muted)] hover:bg-[var(--color-card-bg)] hover:text-[var(--color-text-main)]'
              }`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      {children}
    </WorkoutPage>
  );
}

export function WorkoutStart({
  workoutDays,
  exerciseCount,
  onStart,
  onOpenProgram,
  empty,
  scheduleMode,
  suggestedDays
}: {
  workoutDays: Pick<WorkoutDay, 'id' | 'name' | 'day_of_week' | 'is_active'>[];
  exerciseCount: (dayId: string) => number;
  onStart: (dayId: string) => void;
  onOpenProgram: () => void;
  empty?: ReactNode;
  scheduleMode?: WorkoutScheduleMode;
  suggestedDays?: ReadonlySet<string>;
}) {
  return (
    <section className="intro-surface rounded-3xl border border-[var(--color-border)] px-5 py-6 sm:px-8">
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Chọn buổi tập</h1>
      <p className="mb-5 text-sm text-[var(--color-text-muted)]">
        Chọn một ngày tập để bắt đầu ghi nhận.
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {workoutDays
          .filter((d) => d.is_active !== false)
          .map((day, index) => {
            const activeExCount = exerciseCount(day.id);
            const canStart = activeExCount > 0;
            const dayLabel =
              scheduleMode === 'rotation'
                ? `Buổi ${index + 1}`
                : scheduleMode === 'weekly'
                  ? WORKOUT_WEEKDAYS[day.day_of_week]
                  : `Ngày ${day.day_of_week}`;

            return (
              <button
                key={day.id}
                onClick={() => (canStart ? onStart(day.id) : onOpenProgram())}
                className={`group flex flex-col items-center justify-center rounded-2xl border p-5 text-center transition-colors ${
                  canStart
                    ? 'bg-[var(--color-app-bg)] hover:bg-[var(--color-primary)]/10 hover:border-[var(--color-primary)]/50 border-[var(--color-border)]'
                    : 'bg-[var(--color-card-bg)]/50 border-red-500/20 hover:border-red-500/50 hover:bg-red-500/5'
                }`}
              >
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 transition-colors border ${
                    canStart
                      ? 'bg-[var(--color-card-bg)] group-hover:bg-[var(--color-primary)]/20 border-[var(--color-border)] group-hover:border-[var(--color-primary)]/50'
                      : 'bg-red-500/10 border-red-500/20 group-hover:bg-red-500/20'
                  }`}
                >
                  <Play
                    className={`w-5 h-5 ml-1 transition-colors ${canStart ? 'text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)]' : 'text-red-400'}`}
                  />
                </div>
                <h3 className="font-bold text-lg">{day.name}</h3>
                {suggestedDays?.has(day.id) && (
                  <p className="text-xs font-semibold text-[var(--color-primary)]">
                    {scheduleMode === 'rotation'
                      ? 'Buổi kế tiếp'
                      : 'Lịch hôm nay'}
                  </p>
                )}
                {!canStart ? (
                  <p className="text-[10px] text-red-400 uppercase tracking-widest mt-1 font-bold">
                    Chưa Có Bài Tập
                  </p>
                ) : (
                  <p className="text-[10px] text-[var(--color-text-muted)] uppercase tracking-widest mt-1">
                    {dayLabel} • {activeExCount} bài
                  </p>
                )}
              </button>
            );
          })}
      </div>
      {workoutDays.length === 0 && empty}
    </section>
  );
}
