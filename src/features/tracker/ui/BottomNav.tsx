import { Timer } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useRestTimer } from '../../workout/model/useRestTimer';
import { useTrackerStore } from '../model/tracker-store';
import { navItems } from '../../../shared/routing/nav';

export default function BottomNav() {
  const { remaining, active: restTimerActive } = useRestTimer();
  const resetRestTimer = useTrackerStore((state) => state.resetRestTimer);

  const m = Math.floor(remaining / 60)
    .toString()
    .padStart(2, '0');
  const s = (remaining % 60).toString().padStart(2, '0');

  return (
    <>
      <nav
        aria-label="Điều hướng phụ"
        className="relative z-50 shrink-0 border-t border-[var(--color-border)] bg-[var(--color-panel-bg)] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {/* Mobile Timer Pill - Renders above the nav bar when active */}
        {restTimerActive && (
          <div className="absolute left-4 right-4 -top-16 flex justify-center pointer-events-none">
            <div className="bg-[var(--color-app-bg)]/90 backdrop-blur-md border border-[var(--color-border)] shadow-lg rounded-full px-4 py-2 flex items-center gap-3 pointer-events-auto shadow-[var(--color-primary)]/10">
              <Timer className="w-4 h-4 text-blue-400 animate-pulse" />
              <div className="font-bold text-sm tracking-wider">
                {m}:{s}{' '}
                <span className="text-xs text-[var(--color-text-muted)] font-normal ml-1 uppercase">
                  Đang Nghỉ
                </span>
              </div>
              <button
                onClick={resetRestTimer}
                className="ml-2 text-[10px] bg-[var(--color-card-bg)] border border-[var(--color-border)] px-2 py-1 rounded hover:bg-[var(--color-card-hover)] transition-colors active:scale-95 min-h-[30px]"
                aria-label="Làm mới thời gian nghỉ"
              >
                Làm Mới
              </button>
            </div>
          </div>
        )}

        <ul className="grid grid-cols-6 gap-0.5 p-1 sm:gap-2 sm:px-3">
          {navItems.map((item) => (
            <li key={item.id} className="min-w-0">
              <NavLink
                to={item.path}
                end={item.id !== 'workout'}
                className="flex min-h-12 touch-manipulation flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-1.5 text-center text-[10px] font-medium leading-tight text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text-main)] focus-visible:outline-offset-[-2px] aria-[current=page]:bg-[var(--color-primary)]/12 aria-[current=page]:text-[var(--color-primary)]"
              >
                <item.icon
                  aria-hidden="true"
                  className="size-[18px] shrink-0"
                />
                <span>{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
