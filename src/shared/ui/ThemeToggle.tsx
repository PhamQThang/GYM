import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  getActiveTheme,
  getThemePreference,
  setThemePreference,
  subscribeToTheme
} from '../lib/theme';
import { showToast } from '../lib/toast';

export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getActiveTheme,
    getActiveTheme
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
        showToast(`Đã đổi sang giao diện ${label.toLowerCase()}.`);
      }}
      className="inline-flex min-h-11 min-w-[4.5rem] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-panel-bg px-3 text-xs font-semibold text-text-main transition-colors hover:bg-card-hover"
    >
      <Icon aria-hidden="true" className="size-3.5 text-primary" />
      {label}
    </button>
  );
}

export function ThemeSettings() {
  const preference = useSyncExternalStore(
    subscribeToTheme,
    getThemePreference,
    getThemePreference
  );
  return (
    <fieldset>
      <legend className="mb-3 text-lg font-semibold">Giao diện</legend>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['light', 'Sáng'],
            ['dark', 'Tối'],
            ['system', 'Theo hệ thống']
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold has-checked:border-primary has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              className="size-4 accent-primary"
              name="theme"
              value={value}
              checked={preference === value}
              onChange={() => setThemePreference(value)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
