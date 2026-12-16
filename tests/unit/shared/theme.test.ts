import { afterEach, describe, expect, it, vi } from 'vitest';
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
    [null, true, 'dark'],
    ['unsupported', false, 'light']
  ] as const)(
    'uses the system appearance when saved preference is %s',
    (saved, dark, expected) => {
      mockBrowserTheme(saved, dark);
      expect(getInitialTheme()).toBe(expected);
    }
  );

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
