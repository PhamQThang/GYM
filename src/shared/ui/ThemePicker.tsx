import { useState } from 'react';
import { ChevronDown, Moon, Sun } from 'lucide-react';
import { setThemePreference, type Theme } from '../lib/theme';

export function ThemePicker() {
  const [theme, setTheme] = useState<Theme>(() =>
    typeof document !== 'undefined' &&
    document.documentElement.dataset.theme === 'dark'
      ? 'dark'
      : 'light'
  );
  const Icon = theme === 'dark' ? Moon : Sun;

  return (
    <div className="relative w-fit shrink-0">
      <Icon
        aria-hidden="true"
        className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-primary"
      />
      <select
        aria-label="Giao diện"
        value={theme}
        onChange={(event) => {
          const selected = event.target.value === 'dark' ? 'dark' : 'light';
          setThemePreference(selected);
          setTheme(selected);
        }}
        className="min-h-10 cursor-pointer appearance-none rounded-lg border border-border bg-panel-bg pe-7 ps-8 text-xs font-semibold text-text-main transition-colors hover:bg-card-hover"
      >
        <option value="light">Sáng</option>
        <option value="dark">Tối</option>
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute end-2 top-1/2 size-3 -translate-y-1/2 text-text-muted"
      />
    </div>
  );
}
