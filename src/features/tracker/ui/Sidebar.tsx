import { Flame, Timer, Dumbbell } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { navItems } from '../../../shared/routing/nav';
import { useTrackerStore } from '../model/tracker-store';
import { useRestTimer } from '../../workout/model/useRestTimer';
import { calculateWorkoutStreak } from '../model/analytics';

export default function Sidebar() {
  const user = useTrackerStore((s) => s.user);
  const resetRestTimer = useTrackerStore((s) => s.resetRestTimer);
  const workoutHistory = useTrackerStore((s) => s.workoutHistory);
  const { remaining, active: restTimerActive } = useRestTimer();

  const m = Math.floor(remaining / 60)
    .toString()
    .padStart(2, '0');
  const s = (remaining % 60).toString().padStart(2, '0');
  const streak = calculateWorkoutStreak(workoutHistory);

  return (
    <aside className="z-20 hidden h-full w-56 shrink-0 flex-col overflow-y-auto border-r border-[var(--color-border)] bg-[var(--color-panel-bg)] lg:flex">
      <div className="flex min-h-16 shrink-0 items-center gap-3 border-b border-[var(--color-border)] px-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-on-primary">
          <Flame aria-hidden="true" className="size-5" />
        </span>
        <span className="text-sm font-bold">PULSE / KINETIC</span>
      </div>

      <nav aria-label="Điều hướng chính" className="flex-1 px-3 py-5">
        <ul className="space-y-1">
          {navItems.map((item) => (
            <li key={item.id}>
              <NavLink
                to={item.path}
                end={item.id !== 'workout'}
                className="flex min-h-11 items-center gap-3 rounded-lg border border-transparent px-3 text-sm font-medium text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-card-bg)] hover:text-[var(--color-text-main)] aria-[current=page]:border-[var(--color-primary)]/25 aria-[current=page]:bg-[var(--color-primary)]/12 aria-[current=page]:text-[var(--color-primary)]"
              >
                <item.icon
                  aria-hidden="true"
                  className="size-[18px] shrink-0"
                />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="space-y-3 px-3 pb-4">
        {/* Streak */}
        <div className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-card-bg)] p-3">
          <div className="flex items-center gap-3">
            <Flame className="w-5 h-5 text-orange-400" />
            <div>
              <div className="font-semibold text-sm">
                {streak > 0 ? `${streak} ngày` : 'Chưa có'}
              </div>
              <div className="text-[10px] text-[var(--color-text-muted)]">
                Chuỗi ngày tập
              </div>
            </div>
          </div>
        </div>

        {/* Timer */}
        {restTimerActive && (
          <div className="bg-[var(--color-app-bg)] rounded-xl p-4 border border-[var(--color-border)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Timer className="w-5 h-5 text-blue-400" />
              <div>
                <div className="font-semibold text-sm">
                  {m}:{s}
                </div>
                <div className="text-[10px] text-[var(--color-text-muted)]">
                  Đang Nghỉ
                </div>
              </div>
            </div>
            <button
              onClick={resetRestTimer}
              className="text-[10px] bg-[var(--color-card-bg)] border border-[var(--color-border)] px-2 py-1 rounded hover:bg-[var(--color-card-hover)] transition-colors"
            >
              Làm Mới
            </button>
          </div>
        )}
        <div className="flex items-center gap-2.5 border-t border-[var(--color-border)] px-1 pt-4">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--color-card-bg)] text-[var(--color-primary)]">
            <Dumbbell aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0 text-xs">
            <p className="break-words font-semibold">{user.name}</p>
            <p className="mt-0.5 text-[var(--color-text-muted)]">
              {user.current_weight > 0
                ? `${user.current_weight.toFixed(1)} kg`
                : 'Chưa ghi cân nặng'}
            </p>
            <p className="text-[var(--color-text-muted)]">
              {user.target_weight > 0
                ? `Mục tiêu ${user.target_weight.toFixed(1)} kg`
                : 'Chưa đặt mục tiêu cân nặng'}
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}
