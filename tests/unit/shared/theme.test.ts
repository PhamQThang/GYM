import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeToggle } from '@/src/shared/ui/ThemeToggle';
import {
  applyTheme,
  getInitialTheme,
  setThemePreference
} from '@/src/shared/lib/theme';

afterEach(() => vi.unstubAllGlobals());

function mockBrowserTheme(saved: string | null, prefersDark: boolean) {
  vi.stubGlobal('window', {
    localStorage: { getItem: () => saved },
    matchMedia: () => ({ matches: prefersDark })
  });
}

describe('theme preference', () => {
  it.each([
    ['light', true],
    ['dark', false]
  ] as const)(
    'uses saved %s even with a different system theme',
    (saved, dark) => {
      mockBrowserTheme(saved, dark);
      expect(getInitialTheme()).toBe(saved);
    }
  );

  it.each([
    [null, true],
    ['unsupported', false]
  ] as const)('uses light when saved preference is %s', (saved, dark) => {
    mockBrowserTheme(saved, dark);
    expect(getInitialTheme()).toBe('light');
  });

  it('follows a saved system preference only while it is selected', () => {
    const dataset = { theme: 'light' };
    const listeners = new Set<() => void>();
    const media = {
      matches: true,
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn)
    };
    const setItem = vi.fn();
    vi.stubGlobal('document', { documentElement: { dataset } });
    vi.stubGlobal('window', {
      localStorage: { getItem: () => 'system', setItem },
      matchMedia: () => media
    });
    expect(getInitialTheme()).toBe('system');
    applyTheme(getInitialTheme());
    expect(dataset.theme).toBe('dark');
    setThemePreference('system');
    expect(setItem).toHaveBeenCalledWith('pulse-tracker-theme', 'system');
    expect(listeners.size).toBe(1);
    media.matches = false;
    listeners.forEach((fn) => fn());
    expect(dataset.theme).toBe('light');
    setThemePreference('dark');
    expect(listeners.size).toBe(0);
    expect(dataset.theme).toBe('dark');
  });

  it('applies the selection even when browser storage is unavailable', () => {
    const dataset = { theme: 'light' };
    vi.stubGlobal('document', { documentElement: { dataset } });
    vi.stubGlobal('window', {
      get localStorage() {
        throw new Error('Storage unavailable');
      }
    });

    setThemePreference('dark');
    expect(dataset.theme).toBe('dark');
  });
});

it.each([
  ['dark', 'sáng'],
  ['light', 'tối']
])('shows the action to switch from %s to %s', (theme, target) => {
  vi.stubGlobal('document', { documentElement: { dataset: { theme } } });
  const markup = renderToStaticMarkup(createElement(ThemeToggle));

  expect(markup).toContain(`aria-label="Chuyển sang giao diện ${target}"`);
});
