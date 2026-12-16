import { expect, test, type Page } from '@playwright/test';
import { owner } from './tracker-fixture';

const authOrigin = 'https://nutrition-e2e.supabase.co';
const email = 'signup@example.test';
const fullName = 'Nguyễn Minh Anh';
const authUser = {
  id: owner,
  email,
  aud: 'authenticated',
  user_metadata: { full_name: fullName }
};

async function mockSignUp(page: Page) {
  const requests: { redirect: string | null; body: unknown }[] = [];
  let tracker: { revision: number; payload: unknown } | null = null;
  await page.route(`${authOrigin}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': 'http://127.0.0.1:3187',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers':
        request.headers()['access-control-request-headers'] ??
        'authorization,apikey,content-type,x-client-info'
    };
    const response = (json: unknown, status = 200) =>
      route.fulfill({ status, headers, json });
    if (request.method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers });
    if (url.pathname === '/auth/v1/signup') {
      requests.push({
        redirect: url.searchParams.get('redirect_to'),
        body: request.postDataJSON()
      });
      if (requests.length === 1)
        return response(
          {
            code: 'over_email_send_rate_limit',
            message: 'Email rate limit exceeded'
          },
          429
        );
      return response({
        ...authUser,
        identities: [{ id: owner, provider: 'email' }]
      });
    }
    if (url.pathname === '/auth/v1/user')
      return response({
        ...authUser,
        email_confirmed_at: '2026-12-16T00:00:00Z'
      });
    if (url.pathname === '/rest/v1/profiles')
      return response([{ id: owner, full_name: fullName, role: 'client' }]);
    if (
      url.pathname === '/rest/v1/clients' ||
      url.pathname === '/rest/v1/food_catalog'
    )
      return response([]);
    if (url.pathname === '/rest/v1/personal_tracker_states') {
      if (request.method() === 'GET') return response(tracker ? [tracker] : []);
      if (request.method() === 'POST') {
        tracker = { revision: 1, payload: request.postDataJSON().payload };
        return response({ revision: tracker.revision });
      }
    }
    return route.abort();
  });
  return requests;
}

test('validates signup, preserves the form after a provider error, and shows email confirmation', async ({
  page,
  baseURL
}) => {
  const requests = await mockSignUp(page);
  await page.goto('/login');
  await page.getByRole('link', { name: 'Đăng ký' }).click();
  await expect(page).toHaveURL('/signup');
  const signUp = page.getByRole('button', { name: 'Đăng ký', exact: true });
  const nameInput = page.getByLabel('Họ và tên');
  const passwordInput = page.getByLabel('Mật khẩu', { exact: true });
  await signUp.click();
  await expect(page.getByRole('alert')).toHaveText('Vui lòng nhập họ và tên.');
  await expect(nameInput).toBeFocused();
  await nameInput.fill(` ${fullName} `);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await passwordInput.fill('pulse-test-password');
  await page
    .getByLabel('Nhập lại mật khẩu', { exact: true })
    .fill('does not match');
  await signUp.click();
  await expect(page.getByRole('alert')).toHaveText(
    'Hai mật khẩu chưa trùng khớp.'
  );
  expect(requests).toHaveLength(0);

  await page
    .getByRole('button', { name: 'Hiện mật khẩu', exact: true })
    .click();
  await expect(passwordInput).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ẩn mật khẩu', exact: true }).click();
  await expect(passwordInput).toHaveAttribute('type', 'password');
  await page
    .getByLabel('Nhập lại mật khẩu', { exact: true })
    .fill('pulse-test-password');
  await signUp.click();
  await expect(page.getByRole('alert')).toHaveText(
    'Bạn đã thử nhiều lần. Vui lòng đợi một lát rồi thử lại.'
  );
  await expect(nameInput).toHaveValue(` ${fullName} `);
  await expect(passwordInput).toHaveValue('pulse-test-password');
  await signUp.click();

  await expect(
    page.getByRole('heading', { name: 'Xác nhận email' })
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText(
    `Đã gửi email xác nhận tới ${email}`
  );
  await expect(page.getByRole('status')).toBeFocused();
  expect(requests).toHaveLength(2);
  expect(requests[1]).toMatchObject({
    redirect: `${baseURL}/auth/callback`,
    body: {
      email,
      password: 'pulse-test-password',
      data: { full_name: fullName }
    }
  });
  await page.getByRole('link', { name: 'Về trang đăng nhập' }).click();
  await expect(page).toHaveURL('/login');
  await page.getByRole('link', { name: 'Đăng ký' }).click();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Tạo tài khoản' })
  ).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toBeEmpty();
});

test('opens the tracker after the SDK consumes an email confirmation callback', async ({
  page
}) => {
  await mockSignUp(page);
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = [
    'eyJhbGciOiJIUzI1NiJ9',
    Buffer.from(JSON.stringify({ sub: owner, exp: expires })).toString(
      'base64url'
    ),
    'fixture'
  ].join('.');
  const params = new URLSearchParams({
    access_token: token,
    expires_in: '3600',
    refresh_token: 'fixture-refresh',
    token_type: 'bearer',
    type: 'signup'
  });
  await page.goto(`/auth/callback#${params}`);
  await expect(page).toHaveURL('/');
  const dashboard = page.getByRole('link', { name: 'Tổng Quan', exact: true });
  await expect(dashboard).toBeVisible();
  await page.reload();
  await expect(dashboard).toBeVisible();
});
