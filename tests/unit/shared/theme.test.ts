import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeToggle } from '@/src/shared/ui/ThemeToggle';
import { getInitialTheme, setThemePreference } from '@/src/shared/lib/theme';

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
