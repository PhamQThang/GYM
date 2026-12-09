import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createPersonalMealPrep } from '../../src/features/nutrition/model/meal-prep';
import type { PersonalTrackerBackup } from '../../src/features/tracker/api/personal-tracker';

const owner = '9bb8cc33-4510-4fde-9a52-97dfee2b9249';
const today = '2026-12-09';
const yesterday = '2026-12-08';
const origin = 'http://127.0.0.1:3187';
const foods = [...new Map(createPersonalMealPrep([]).meals.flatMap(meal =>
  meal.lines.map(({ food }) => [food.id, {
    id: food.id, name: food.name, name_vi: food.name,
    calories_per_serving: food.macros.calories, protein_per_serving: food.macros.protein,
    carbs_per_serving: food.macros.carbs, fat_per_serving: food.macros.fat,
  }] as const))).values()];

async function mockNutrition(context: BrowserContext) {
  let saved: { revision: number; payload: PersonalTrackerBackup } | null = null;
  let offlineWriter: Page | null = null;
  const expires = Math.floor(new Date('2026-12-10T05:00:00Z').getTime() / 1000);
  const authUser = { id: owner, email: 'nutrition@example.test', email_confirmed_at: '2026-12-08T04:00:00Z', aud: 'authenticated', user_metadata: {} };
  const fixtureToken = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: owner, exp: expires })).toString('base64url'), 'fixture'].join('.');
  await context.addInitScript(({ user, token, expiresAt }) => {
    if (!localStorage.getItem('sb-nutrition-e2e-auth-token')) {
      localStorage.setItem('sb-nutrition-e2e-auth-token', JSON.stringify({
        access_token: token, refresh_token: 'mock-refresh', expires_at: expiresAt, token_type: 'bearer', user,
      }));
    }
  }, { user: authUser, token: fixtureToken, expiresAt: expires });
  await context.route('https://nutrition-e2e.supabase.co/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? 'authorization,apikey,content-type,prefer,x-client-info',
    };
    const response = (json: unknown) => route.fulfill({ status: 200, headers, json });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname === '/auth/v1/user') return response(authUser);
    if (url.pathname === '/rest/v1/profiles') return response([{ id: owner, full_name: 'Người thử', role: 'pt' }]);
    if (url.pathname === '/rest/v1/clients') return response([]);
    if (url.pathname === '/rest/v1/food_catalog') return response(foods);
    if (url.pathname === '/rest/v1/personal_tracker_states') {
      if (request.method() === 'GET') return response(saved ? [saved] : []);
      if (!saved && request.method() === 'POST') {
        saved = { revision: 1, payload: request.postDataJSON().payload };
        return response({ revision: saved.revision });
      }
      if (!saved) return response([]);
      if (request.frame().page() === offlineWriter) return route.abort('internetdisconnected');
      if (url.searchParams.get('revision') !== 'eq.' + saved.revision) return response([]);
      saved = { revision: saved.revision + 1, payload: request.postDataJSON().payload };
      return response({ revision: saved.revision });
    }
    return route.abort();
  });

  return {
    current: () => saved?.payload,
    blockWritesFrom: (page: Page | null) => { offlineWriter = page; },
  };
}

const mealCard = (page: Page, name: string) =>
  page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) });

async function openNutrition(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-09T05:00:00Z'));
  await page.goto('/nutrition');
}

test('dời và chia meal prep, ghi bữa thay và ghi bù qua một lần tải lại', async ({ page, context }) => {
  const api = await mockNutrition(context);
  const meal = (name: string) => mealCard(page, name);
  await openNutrition(page);
  await page.getByRole('button', { name: 'Dùng meal plan 3 bữa' }).click();
  await expect(meal('Bữa sáng')).toContainText('200 g');
  await expect(meal('Bữa trưa')).toContainText('3 quả');
  await expect(page.getByRole('region', { name: 'Tổng dinh dưỡng ngày' })).toContainText('2.438,6 kcal');
  await expect.poll(() => api.current()?.schema_version).toBe(2);

  await meal('Bữa sáng').getByRole('button', { name: 'Dời hoặc chia' }).click();
  await page.getByRole('combobox', { name: 'Bữa đích', exact: true }).selectOption({ label: 'Bữa trưa' });
  await page.getByRole('button', { name: 'Chuyển phần đã chọn' }).click();
  await expect(meal('Bữa sáng')).toContainText('Đã dời');
  await meal('Bữa trưa').getByRole('button', { name: 'Dời hoặc chia' }).click();
  const allocatedInputs = page.getByRole('textbox', { name: /Số gam/ });
  for (const input of await allocatedInputs.all()) await input.fill('0');
  await allocatedInputs.first().fill('50');
  await page.getByRole('combobox', { name: 'Bữa đích', exact: true }).selectOption({ label: 'Bữa tối' });
  await page.getByRole('button', { name: 'Chuyển phần đã chọn' }).click();
  await expect(meal('Bữa tối').getByText('50 g', { exact: true })).toBeVisible();

  await meal('Bữa trưa').getByRole('button', { name: 'Ăn đúng kế hoạch' }).click();
  await expect(meal('Bữa trưa')).toContainText('Đã ghi');
  await expect(meal('Bữa sáng')).toContainText('Đã dời');
  await meal('Bữa tối').getByRole('button', { name: 'Ăn thêm hoặc ăn thay' }).click();
  await page.getByLabel('Ăn thay phần đang dự kiến').check();
  await page.getByLabel('Nhập nhanh theo số liệu biết được').check();
  await page.getByLabel('Tên món').fill('Bữa ngoài');
  await page.getByLabel('Kcal', { exact: true }).fill('450');
  await page.getByLabel('Protein (g)', { exact: true }).fill('25');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByText('Một số món còn thiếu chỉ số dinh dưỡng.')).toBeVisible();
  await expect(meal('Bữa tối')).toContainText('Bữa ngoài');

  await page.getByLabel('Ngày dinh dưỡng').fill(yesterday);
  await page.getByRole('button', { name: 'Mở bữa để ghi' }).click();
  await meal('Bữa sáng').getByRole('button', { name: 'Ghi món đã ăn' }).click();
  await page.getByLabel('Nhập nhanh theo số liệu biết được').check();
  await page.getByLabel('Tên món').fill('Bữa ghi bù');
  await page.getByLabel('Kcal', { exact: true }).fill('300');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect.poll(() => api.current()?.data.mealItems.some(item => item.name === 'Bữa ghi bù')).toBe(true);

  await page.reload();
  await expect(page.getByLabel('Ngày dinh dưỡng')).toHaveValue(today);
  await expect(meal('Bữa tối')).toContainText('Bữa ngoài');
  await page.getByLabel('Ngày dinh dưỡng').fill(yesterday);
  await expect(meal('Bữa sáng')).toContainText('Bữa ghi bù');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('giữ bản nháp meal prep khi mất mạng và khi hai tab ghi khác nhau', async ({ page, context }) => {
  const api = await mockNutrition(context);
  await openNutrition(page);
  await page.getByRole('button', { name: 'Dùng meal plan 3 bữa' }).click();
  await expect.poll(() => api.current()?.schema_version).toBe(2);

  const other = await context.newPage();
  await openNutrition(other);
  await expect(mealCard(other, 'Bữa trưa')).toContainText('500 g');
  api.blockWritesFrom(page);
  await mealCard(page, 'Bữa sáng').getByRole('button', { name: 'Ăn đúng kế hoạch' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã giữ bản nháp trên máy' })).toBeVisible();
  expect(api.current()?.data.mealItems).toHaveLength(0);
  api.blockWritesFrom(null);
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect.poll(() => api.current()?.data.mealItems.length).toBe(2);

  await mealCard(other, 'Bữa trưa').getByRole('button', { name: 'Ăn đúng kế hoạch' }).click();
  await expect(other.getByRole('status').filter({ hasText: 'Bản Supabase đã đổi trên một phiên khác.' })).toBeVisible();
  await expect(mealCard(other, 'Bữa trưa')).toContainText('Đã ghi');
  expect(api.current()?.data.mealItems).toHaveLength(2);
});
