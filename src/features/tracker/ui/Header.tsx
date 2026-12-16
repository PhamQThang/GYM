import type { ReactNode } from 'react';
import { Calendar, Flame } from 'lucide-react';
import { ThemeToggle } from '../../../shared/ui/ThemeToggle';
import { formatTodayVietnamese } from '../model/analytics';

export default function Header({
  today,
  connection
}: {
  today: string;
  connection: ReactNode;
}) {
  return (
    <header className="z-10 shrink-0 border-b border-[var(--color-border)] bg-[var(--color-app-bg)]/80">
      <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 sm:px-6 xl:px-10">
        <div className="flex items-center gap-2 py-1.5 text-xs font-bold text-[var(--color-text-main)] lg:hidden">
          <Flame
            aria-hidden="true"
            className="size-4 text-[var(--color-primary)]"
          />
          <span>PULSE / KINETIC</span>
        </div>
        <div className="flex items-center gap-2 py-1.5 text-xs font-medium text-[var(--color-text-muted)] sm:text-sm">
          <Calendar aria-hidden="true" className="size-4 shrink-0" />
          <span>{formatTodayVietnamese(today)}</span>
        </div>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
        {connection && (
          <div className="w-full border-t border-border/70 pt-1.5 sm:w-auto sm:border-0 sm:pt-0">
            {connection}
          </div>
        )}
      </div>
    </header>
  );
}
