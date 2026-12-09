import { expect, test, type Page } from '@playwright/test';
import { createPersonalMealPrep } from '../../src/features/nutrition/model/meal-prep';
import { mockTracker } from './tracker-fixture';

const today = '2026-12-09';
const yesterday = '2026-12-08';
const foods = [...new Map(createPersonalMealPrep([]).meals.flatMap(meal =>
  meal.lines.map(({ food }) => [food.id, {
    id: food.id, name: food.name, name_vi: food.name,
    calories_per_serving: food.macros.calories, protein_per_serving: food.macros.protein,
    carbs_per_serving: food.macros.carbs, fat_per_serving: food.macros.fat,
  }] as const))).values()];


const mealCard = (page: Page, name: string) =>
  page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) });

async function openNutrition(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-09T05:00:00Z'));
  await page.goto('/nutrition');
}

test('dời và chia meal prep, ghi bữa thay và ghi bù qua một lần tải lại', async ({ page, context }) => {
  const api = await mockTracker(context, { foods });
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
  const api = await mockTracker(context, { foods });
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
