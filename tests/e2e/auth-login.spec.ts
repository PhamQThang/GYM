import { expect, test } from '@playwright/test';
import { mockTracker, owner } from './tracker-fixture';

const authOrigin = 'https://nutrition-e2e.supabase.co';

test('hiển thị form đăng nhập ở chế độ sáng và giữ email khi thử lại', async ({
  context,
  page,
  baseURL
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await mockTracker(context, { signedIn: false });
  const emailAddress = 'login@example.test';
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const user = {
    id: owner,
    email: emailAddress,
    aud: 'authenticated',
    email_confirmed_at: '2026-12-16T00:00:00Z',
    user_metadata: {}
  };
  const token = [
    'eyJhbGciOiJIUzI1NiJ9',
    Buffer.from(JSON.stringify({ sub: owner, exp: expires })).toString(
      'base64url'
    ),
    'fixture'
  ].join('.');
  let releaseSignIn!: () => void;
  const signInGate = new Promise<void>((resolve) => {
    releaseSignIn = resolve;
  });
  let submissions = 0;
  await page.route(
    `${authOrigin}/auth/v1/token?grant_type=password`,
    async (route) => {
      const headers = {
        'access-control-allow-origin': baseURL!,
        'access-control-allow-headers':
          route.request().headers()['access-control-request-headers'] ?? '',
        'access-control-allow-methods': 'POST, OPTIONS'
      };
      if (route.request().method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers });
      submissions++;
      await signInGate;
      if (route.request().postDataJSON().password === 'fixture-valid-password')
        return route.fulfill({
          status: 200,
          headers,
          json: {
            access_token: token,
            expires_in: 3600,
            expires_at: expires,
            refresh_token: 'fixture-refresh',
            token_type: 'bearer',
            user
          }
        });
      return route.fulfill({
        status: 400,
        headers,
        json: {
          code: 'invalid_credentials',
          message: 'Invalid login credentials'
        }
      });
    }
  );
  await page.goto('/login');

  const email = page.getByLabel('Email', { exact: true });
  const password = page.getByLabel('Mật khẩu', { exact: true });
  await expect(email).toBeVisible();
  await expect(password).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Tiếp tục với Google' })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Chuyển sang giao diện/ })
  ).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);

  await email.fill(emailAddress);
  await page.keyboard.press('Tab');
  await expect(password).toBeFocused();
  await expect(password).not.toHaveCSS('box-shadow', 'none');
  await page.keyboard.press('Shift+Tab');
  await expect(email).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(password).toBeFocused();
  expect(submissions).toBe(0);
  await page.keyboard.press('Tab');
  const reveal = page.getByRole('button', { name: 'Hiện mật khẩu' });
  await expect(reveal).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Quên mật khẩu?' })
  ).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(password).toBeFocused();
  await password.fill('fixture-password');
  await page.getByRole('button', { name: 'Hiện mật khẩu' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ẩn mật khẩu' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  try {
    await password.press('Enter');
    await expect.poll(() => submissions).toBe(1);
    await expect(email).toBeDisabled();
    await expect(password).toBeDisabled();
    await expect(reveal).toBeDisabled();
    await expect(
      page.getByRole('button', { name: 'Đang đăng nhập…' })
    ).toBeDisabled();
    await page.keyboard.press('Enter');
  } finally {
    releaseSignIn();
  }
  await expect(page.getByRole('alert')).toHaveText(
    'Email hoặc mật khẩu không đúng.'
  );
  expect(submissions).toBe(1);
  await expect(email).toHaveValue(emailAddress);
  await expect(
    page.getByRole('link', { name: 'Quên mật khẩu?' })
  ).toHaveAttribute('href', '/forgot-password');

  let releaseTracker!: () => void;
  const trackerGate = new Promise<void>((resolve) => {
    releaseTracker = resolve;
  });
  await page.route('**/rest/v1/personal_tracker_states?*', async (route) => {
    if (route.request().method() === 'GET') await trackerGate;
    await route.fallback();
  });
  try {
    await password.fill('fixture-valid-password');
    await password.press('Enter');
    await expect(page).toHaveURL('/');
    await expect(
      page.getByRole('status').filter({ hasText: 'Đang mở tracker…' })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Tracker cá nhân' })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Chuyển sang giao diện/ })
    ).toHaveCount(0);
  } finally {
    releaseTracker();
  }
  await expect(page.getByRole('link', { name: 'Tổng Quan' })).toBeVisible();
});

test('mở đúng luồng Google từ form đăng nhập mới', async ({
  page,
  baseURL
}) => {
  await page.route(`${authOrigin}/auth/v1/authorize?*`, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<main>Google OAuth thử nghiệm</main>'
    })
  );
  await page.goto('/login');
  const [request] = await Promise.all([
    page.waitForRequest((request) =>
      request.url().startsWith(`${authOrigin}/auth/v1/authorize?`)
    ),
    page.getByRole('button', { name: 'Tiếp tục với Google' }).click()
  ]);
  const params = new URL(request.url()).searchParams;
  expect(params.get('provider')).toBe('google');
  expect(params.get('redirect_to')).toBe(`${baseURL}/auth/callback`);
  await expect(page.getByText('Google OAuth thử nghiệm')).toBeVisible();
});
