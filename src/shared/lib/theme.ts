export type Theme = 'light' | 'dark';
export type ThemePreference = Theme | 'system';

const subscribers = new Set<() => void>();
let stopFollowingSystem: (() => void) | undefined;

export function subscribeToTheme(onChange: () => void) {
  subscribers.add(onChange);
  return () => subscribers.delete(onChange);
}

export function getActiveTheme(): Theme {
  return typeof document !== 'undefined' &&
    document.documentElement.dataset.theme === 'dark'
    ? 'dark'
    : 'light';
}

export function getThemePreference(): ThemePreference {
  return typeof document !== 'undefined' &&
    document.documentElement.dataset.themePreference === 'system'
    ? 'system'
    : getActiveTheme();
}

const storageKey = 'pulse-tracker-theme';

export function getInitialTheme(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved === 'light' || saved === 'dark' || saved === 'system')
      return saved;
  } catch {
    // Storage may be disabled in this browser.
  }
  return 'light';
}

export function applyTheme(preference: ThemePreference) {
  stopFollowingSystem?.();
  stopFollowingSystem = undefined;
  const root = document.documentElement;
  root.dataset.themePreference = preference;
  const update = (theme: Theme) => {
    root.dataset.theme = theme;
    subscribers.forEach((notify) => notify());
  };
  if (preference !== 'system') {
    update(preference);
    return;
  }
  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  const sync = () => update(media?.matches ? 'dark' : 'light');
  sync();
  if (media) {
    media.addEventListener('change', sync);
    stopFollowingSystem = () => media.removeEventListener('change', sync);
  }
}

export function setThemePreference(theme: ThemePreference) {
  applyTheme(theme);
  try {
    window.localStorage.setItem(storageKey, theme);
  } catch {
    // The new colors still apply to the open page.
  }
}
