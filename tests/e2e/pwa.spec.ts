import { expect, test } from '@playwright/test';
import { mockTracker, owner } from './tracker-fixture';

test('mở lại trang đăng nhập từ tài nguyên tĩnh khi mất mạng', async ({
  context,
  page
}) => {
  await mockTracker(context, { signedIn: false });
  await page.goto('/login');

  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    'content',
    '#f4f1eb'
  );
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href',
    '/favicon.svg'
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    'href',
    '/manifest.webmanifest'
  );
  const manifest = await page.evaluate(async () =>
    (await fetch('/manifest.webmanifest')).json()
  );
  expect(manifest).toMatchObject({
    lang: 'vi',
    name: 'PULSE / KINETIC — Theo dõi tập luyện',
    short_name: 'PULSE',
    display: 'standalone',
    start_url: '/',
    icons: [
      { sizes: '192x192', type: 'image/png' },
      { sizes: '512x512', type: 'image/png' }
    ]
  });

  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state))
    .toBe('activated');

  await context.setOffline(true);
  const response = await page.reload();
  expect(response?.fromServiceWorker()).toBe(true);
  await expect(
    page.getByRole('button', { name: 'Tiếp tục với Google' })
  ).toBeVisible();
  const iconSizes = await page.evaluate(async (icons: { src: string }[]) => {
    return Promise.all(
      icons.map(async ({ src }) => {
        const icon = new Image();
        icon.src = src;
        await icon.decode();
        return `${icon.naturalWidth}x${icon.naturalHeight}`;
      })
    );
  }, manifest.icons);
  expect(iconSizes).toEqual(['192x192', '512x512']);
});

test('mở callback Google qua mạng khi service worker đang hoạt động', async ({
  context,
  page
}) => {
  await mockTracker(context, { signedIn: false });
  await page.route('**/auth/v1/authorize?*', (route) => {
    const redirect = new URL(
      new URL(route.request().url()).searchParams.get('redirect_to')!
    );
    redirect.searchParams.set('fixture', 'google');
    const expires = Math.floor(Date.now() / 1000) + 3600;
    const token = [
      'eyJhbGciOiJIUzI1NiJ9',
      Buffer.from(JSON.stringify({ sub: owner, exp: expires })).toString(
        'base64url'
      ),
      'fixture'
    ].join('.');
    redirect.hash = new URLSearchParams({
      access_token: token,
      expires_in: '3600',
      refresh_token: 'fixture-refresh',
      token_type: 'bearer'
    }).toString();
    return route.fulfill({
      status: 302,
      headers: { location: redirect.href }
    });
  });
  await page.goto('/login');
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state))
    .toBe('activated');

  const [callback, user, tracker] = await Promise.all([
    page.waitForResponse((response) =>
      response.url().includes('/auth/callback?fixture=google')
    ),
    page.waitForResponse((response) =>
      response.url().endsWith('/auth/v1/user')
    ),
    page.waitForResponse((response) =>
      response.url().includes('/rest/v1/personal_tracker_states?')
    ),
    page.getByRole('button', { name: 'Tiếp tục với Google' }).click()
  ]);

  expect(callback.ok()).toBe(true);
  expect(callback.fromServiceWorker()).toBe(false);
  expect(user.ok()).toBe(true);
  expect(user.fromServiceWorker()).toBe(false);
  expect(tracker.ok()).toBe(true);
  expect(tracker.fromServiceWorker()).toBe(false);
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('link', { name: 'Tổng Quan' })).toBeVisible();

  const cachedUrls = await page.evaluate(async () => {
    const entries = await Promise.all(
      (await caches.keys()).map(async (key) => (await caches.open(key)).keys())
    );
    return entries.flat().map((entry) => entry.url);
  });
  const paths = cachedUrls.map((url) => new URL(url).pathname);
  expect(paths).toContain('/index.html');
  expect(paths).toContain('/registerSW.js');
  expect(paths).toContainEqual(
    expect.stringMatching(/^\/assets\/signup-training-.+\.webp$/)
  );
  for (const url of cachedUrls) {
    const { origin, pathname } = new URL(url);
    expect(origin).toBe(new URL(page.url()).origin);
    expect(pathname).toMatch(
      /^\/(?:assets\/|index\.html$|registerSW\.js$|manifest\.webmanifest$|favicon\.svg$|icon-(192|512)\.png$)/
    );
  }
});
