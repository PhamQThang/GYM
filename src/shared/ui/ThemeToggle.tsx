import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { setThemePreference, type Theme } from '../lib/theme';
import { showToast } from '../lib/toast';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() =>
    typeof document !== 'undefined' &&
    document.documentElement.dataset.theme === 'dark'
      ? 'dark'
      : 'light'
  );
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  const Icon = nextTheme === 'dark' ? Moon : Sun;
  const label = nextTheme === 'dark' ? 'Tối' : 'Sáng';

  return (
    <button
      type="button"
      aria-label={`Chuyển sang giao diện ${label.toLowerCase()}`}
      onClick={() => {
        setThemePreference(nextTheme);
        setTheme(nextTheme);
        showToast(`Đã đổi sang giao diện ${label.toLowerCase()}.`);
      }}
      className="inline-flex min-h-11 min-w-[4.5rem] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-panel-bg px-3 text-xs font-semibold text-text-main transition-colors hover:bg-card-hover"
    >
      <Icon aria-hidden="true" className="size-3.5 text-primary" />
      {label}
    </button>
  );
}
