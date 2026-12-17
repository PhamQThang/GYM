import { expect, test, type Page } from '@playwright/test';
import { createPersonalMealPrep } from '../../src/features/nutrition/model/meal-prep';
import { mockTracker } from './tracker-fixture';

const today = '2026-12-09';
const yesterday = '2026-12-08';
const foods = [
  ...new Map(
    createPersonalMealPrep([]).meals.flatMap((meal) =>
      meal.lines.map(
        ({ food }) =>
          [
            food.id,
            {
              id: food.id,
              name: food.name,
              name_vi: food.name,
              calories_per_serving: food.macros.calories,
              protein_per_serving: food.macros.protein,
              carbs_per_serving: food.macros.carbs,
              fat_per_serving: food.macros.fat
            }
          ] as const
      )
    )
  ).values()
];

const mealCard = (page: Page, name: string) =>
  page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });

async function openNutrition(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-09T05:00:00Z'));
  await page.goto('/nutrition');
}

for (const width of [390, 320, 1280]) {
  test(`xem và dời phần ăn từ Tổng quan ở ${width}px`, async ({
    page,
    context
  }) => {
    const api = await mockTracker(context, { foods });
    await page.setViewportSize({ width, height: 844 });
    await openNutrition(page);
    const pending = page.getByRole('region', { name: 'Còn theo kế hoạch' });
    await expect(pending).toBeHidden();
    await page.getByRole('button', { name: 'Dùng meal plan 3 bữa' }).click();
    await mealCard(page, 'Bữa trưa')
      .getByRole('button', { name: 'Ăn đúng kế hoạch' })
      .click();
    await expect.poll(() => api.current()?.data.mealItems.length).toBe(5);

    await page.goto('/');
    await page.getByRole('button', { name: 'Xem phần ăn còn lại' }).click();
    await expect(page.getByLabel('Ngày dinh dưỡng')).toHaveValue(today);
    const breakfastLink = pending.getByRole('link', { name: /Bữa sáng/ });
    const breakfast = mealCard(page, 'Bữa sáng');
    const dinner = mealCard(page, 'Bữa tối');
    const remainingDinner = pending
      .getByRole('listitem')
      .filter({ has: page.getByRole('link', { name: /Bữa tối/ }) });
    await expect(pending.getByRole('link', { name: /Bữa trưa/ })).toBeHidden();
    await expect(remainingDinner).toContainText('300 g');
    const kcal = page.getByRole('row', { name: /^Kcal/ });
    await expect(kcal.getByRole('cell').first()).toHaveText('1.185,3 kcal');
    await expect(kcal.getByRole('cell').last()).toHaveText('2.438,6 kcal');
    await breakfastLink.focus();
    await breakfastLink.press('Enter');
    await expect(breakfast).toBeFocused();
    await breakfast.getByRole('button', { name: 'Dời hoặc chia' }).click();
    await page
      .getByRole('combobox', { name: 'Bữa đích', exact: true })
      .selectOption({ label: 'Bữa tối' });
    await page.getByRole('button', { name: 'Chuyển phần đã chọn' }).click();
    await expect(breakfastLink).toBeHidden();
    await expect(remainingDinner).toContainText('500 g');
    await expect(kcal.getByRole('cell').first()).toHaveText('1.185,3 kcal');
    await expect(kcal.getByRole('cell').last()).toHaveText('2.438,6 kcal');

    await dinner.getByRole('button', { name: 'Sửa lượng ăn' }).click();
    const amounts = page.getByRole('textbox', { name: /Số gam/ });
    for (const input of await amounts.all()) await input.fill('0');
    await page
      .getByRole('textbox', { name: /Số gam Cơm trắng/ })
      .first()
      .fill('50');
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(remainingDinner).toContainText('450 g');
    await expect(kcal.getByRole('cell').first()).toHaveText('1.250,3 kcal');
    await expect(kcal.getByRole('cell').last()).toHaveText('2.438,6 kcal');

    await dinner.getByRole('button', { name: 'Ăn thêm hoặc ăn thay' }).click();
    await page.getByLabel('Nhập nhanh theo số liệu biết được').check();
    await page.getByLabel('Tên món').fill('Món ăn thêm chưa rõ chất béo');
    await page.getByLabel('Kcal', { exact: true }).fill('100');
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect.poll(() => api.current()?.data.mealItems.length).toBe(7);
    await page.reload();
    await expect(breakfastLink).toBeHidden();
    await expect(remainingDinner).toContainText('450 g');
    await expect(dinner).toContainText('Đã ăn một phần');
    const fat = page.getByRole('row', { name: /^Fat/ });
    await expect(fat.getByRole('cell').first()).toHaveText(/^≥ /);
    await expect(fat.getByRole('cell').last()).toHaveText(/^≥ /);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);

    await dinner.getByRole('button', { name: 'Ăn đúng kế hoạch' }).click();
    await expect(pending).toContainText('Đã xử lý hết phần đã xếp bữa');
  });
}

test('dời và chia meal prep, ghi bữa thay và ghi bù qua một lần tải lại', async ({
  page,
  context
}) => {
  const api = await mockTracker(context, { foods });
  const meal = (name: string) => mealCard(page, name);
  await openNutrition(page);
  await page.getByRole('button', { name: 'Dùng meal plan 3 bữa' }).click();
  await expect(meal('Bữa sáng')).toContainText('200 g');
  await expect(meal('Bữa trưa')).toContainText('3 quả');
  await expect(
    page.getByRole('region', { name: 'Tổng dinh dưỡng ngày' })
  ).toContainText('2.438,6 kcal');
  await expect
    .poll(() => api.current())
    .toMatchObject({
      schema_version: 3,
      catalog: 'compact',
      data: { nutritionPlan: { setup: expect.any(Object) } }
    });

  await meal('Bữa sáng').getByRole('button', { name: 'Dời hoặc chia' }).click();
  await page
    .getByRole('combobox', { name: 'Bữa đích', exact: true })
    .selectOption({ label: 'Bữa trưa' });
  await page.getByRole('button', { name: 'Chuyển phần đã chọn' }).click();
  await expect(meal('Bữa sáng')).toContainText('Đã dời');
  await meal('Bữa trưa').getByRole('button', { name: 'Dời hoặc chia' }).click();
  const allocatedInputs = page.getByRole('textbox', { name: /Số gam/ });
  for (const input of await allocatedInputs.all()) await input.fill('0');
  await allocatedInputs.first().fill('50');
  await page
    .getByRole('combobox', { name: 'Bữa đích', exact: true })
    .selectOption({ label: 'Bữa tối' });
  await page.getByRole('button', { name: 'Chuyển phần đã chọn' }).click();
  await expect(
    meal('Bữa tối').getByText('50 g', { exact: true })
  ).toBeVisible();

  await meal('Bữa trưa')
    .getByRole('button', { name: 'Ăn đúng kế hoạch' })
    .click();
  await expect(meal('Bữa trưa')).toContainText('Đã ghi');
  await expect(meal('Bữa sáng')).toContainText('Đã dời');
  await meal('Bữa tối')
    .getByRole('button', { name: 'Ăn thêm hoặc ăn thay' })
    .click();
  await page.getByLabel('Ăn thay phần đang dự kiến').check();
  await page.getByLabel('Nhập nhanh theo số liệu biết được').check();
  await page.getByLabel('Tên món').fill('Bữa ngoài');
  await page.getByLabel('Kcal', { exact: true }).fill('450');
  await page.getByLabel('Protein (g)', { exact: true }).fill('25');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(
    page.getByText('Một số món còn thiếu chỉ số dinh dưỡng.')
  ).toBeVisible();
  await expect(meal('Bữa tối')).toContainText('Bữa ngoài');

  await page.getByLabel('Ngày dinh dưỡng').fill(yesterday);
  await page.getByRole('button', { name: 'Mở bữa để ghi' }).click();
  await meal('Bữa sáng').getByRole('button', { name: 'Ghi món đã ăn' }).click();
  await page.getByLabel('Nhập nhanh theo số liệu biết được').check();
  await page.getByLabel('Tên món').fill('Bữa ghi bù');
  await page.getByLabel('Kcal', { exact: true }).fill('300');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect
    .poll(() =>
      api.current()?.data.mealItems.some((item) => item.name === 'Bữa ghi bù')
    )
    .toBe(true);

  await page.reload();
  await expect(page.getByLabel('Ngày dinh dưỡng')).toHaveValue(today);
  await expect(meal('Bữa tối')).toContainText('Bữa ngoài');
  await page.getByLabel('Ngày dinh dưỡng').fill(yesterday);
  await expect(meal('Bữa sáng')).toContainText('Bữa ghi bù');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
});

test('giữ bản nháp meal prep khi mất mạng và khi hai tab ghi khác nhau', async ({
  page,
  context
}) => {
  const api = await mockTracker(context, { foods });
  await openNutrition(page);
  await page.getByRole('button', { name: 'Dùng meal plan 3 bữa' }).click();
  await expect
    .poll(() => api.current())
    .toMatchObject({
      schema_version: 3,
      catalog: 'compact',
      data: { nutritionPlan: { setup: { meals: expect.any(Array) } } }
    });
  await expect(
    page.getByText('Đã lưu thay đổi.', { exact: true })
  ).toBeVisible();

  const other = await context.newPage();
  await openNutrition(other);
  await expect(mealCard(other, 'Bữa trưa')).toContainText('500 g');
  api.blockWritesFrom(page);
  await mealCard(page, 'Bữa sáng')
    .getByRole('button', { name: 'Ăn đúng kế hoạch' })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Đã giữ bản nháp trên máy' })
  ).toBeVisible();
  expect(api.current()?.data.mealItems).toHaveLength(0);
  api.blockWritesFrom(null);
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect.poll(() => api.current()?.data.mealItems.length).toBe(2);

  await mealCard(other, 'Bữa trưa')
    .getByRole('button', { name: 'Ăn đúng kế hoạch' })
    .click();
  await expect(
    other
      .getByRole('status')
      .filter({ hasText: 'Bản Supabase đã đổi trên một phiên khác.' })
  ).toBeVisible();
  await expect(mealCard(other, 'Bữa trưa')).toContainText('Đã ghi');
  expect(api.current()?.data.mealItems).toHaveLength(2);
});

test('chuyển ngày dinh dưỡng qua nửa đêm và giữ ngày cũ khi người dùng chọn ghi bù', async ({
  page,
  context
}) => {
  const api = await mockTracker(context, { foods });
  await page.clock.install({ time: new Date('2026-12-09T16:50:00Z') });
  await page.goto('/nutrition');
  await page.getByRole('button', { name: 'Dùng meal plan 3 bữa' }).click();
  await expect
    .poll(() => api.current()?.data.nutritionPlan.days[today])
    .toBeTruthy();
  const date = page.getByLabel('Ngày dinh dưỡng');
  await expect(date).toHaveValue(today);
  await page.clock.fastForward(10 * 60 * 1000);
  await expect(date).toHaveValue('2026-12-10');
  await mealCard(page, 'Bữa sáng')
    .getByRole('button', { name: 'Ăn đúng kế hoạch' })
    .click();
  await expect
    .poll(() => api.current()?.data.mealItems.map((item) => item.meal_id))
    .toEqual(['prep-template-0-2026-12-10', 'prep-template-0-2026-12-10']);
  await date.fill(today);
  await page.clock.fastForward(24 * 60 * 60 * 1000);
  await expect(date).toHaveValue(today);
  await expect(
    mealCard(page, 'Bữa sáng').getByRole('button', {
      name: 'Ghi bù theo kế hoạch'
    })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await expect(date).toHaveValue('2026-12-11');
});

test('giữ món đang nhập qua nửa đêm đến khi đóng biểu mẫu', async ({
  page,
  context
}) => {
  await mockTracker(context, { foods });
  await page.clock.install({ time: new Date('2026-12-09T16:50:00Z') });
  await page.goto('/nutrition');
  await page.getByRole('button', { name: 'Dùng meal plan 3 bữa' }).click();
  await mealCard(page, 'Bữa sáng')
    .getByRole('button', { name: 'Sửa lượng ăn' })
    .click();
  const grams = page.getByRole('textbox', { name: /Số gam Cơm trắng/ });
  await grams.fill('123');

  await page.clock.fastForward(10 * 60 * 1000);
  await expect(page.getByLabel('Ngày dinh dưỡng')).toHaveValue(today);
  await expect(grams).toHaveValue('123');
  await page.getByRole('button', { name: 'Huỷ', exact: true }).click();
  await expect(page.getByLabel('Ngày dinh dưỡng')).toHaveValue('2026-12-10');
});

test('ghi bữa từ thẻ còn theo kế hoạch rồi tải lại trên điện thoại', async ({
  context,
  page
}) => {
  const api = await mockTracker(context, { foods });
  await page.setViewportSize({ width: 320, height: 844 });
  await openNutrition(page);
  await page.getByRole('button', { name: 'Dùng meal plan 3 bữa' }).click();
  const pending = page.getByRole('region', { name: 'Còn theo kế hoạch' });
  const lunch = pending
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: /Bữa trưa/ }) });
  await expect(lunch).toContainText('12:30');
  await expect(lunch).toContainText('Cơm trắng');
  await expect(lunch).toContainText('500 g');
  const confirm = lunch.getByRole('button', { name: /Ăn đúng kế hoạch/ });
  const detail = mealCard(page, 'Bữa trưa');
  for (const action of ['Sửa lượng ăn', 'Dời hoặc chia']) {
    await detail.getByRole('button', { name: action }).click();
    const grams = page
      .getByRole('textbox', { name: /Số gam Cơm trắng/ })
      .first();
    await grams.fill('120');
    await expect(confirm).toBeDisabled();
    await expect(
      detail.getByRole('button', { name: 'Ăn đúng kế hoạch' })
    ).toBeDisabled();
    await expect(
      pending.getByRole('button', { name: 'Ăn đúng kế hoạch' }).first()
    ).toBeEnabled();
    await expect(grams).toHaveValue('120');
    await page.getByRole('button', { name: 'Huỷ', exact: true }).click();
    await expect(confirm).toBeEnabled();
  }
  await confirm.click();
  await expect.poll(() => api.current()?.data.mealItems.length).toBe(5);
  await page.reload();
  await expect(mealCard(page, 'Bữa trưa')).toContainText('Đã ghi');
  await expect(lunch).toHaveCount(0);
  await expect(pending.getByRole('link')).toHaveCount(2);
  const kcal = page.getByRole('row', { name: /^Kcal/ });
  await expect(kcal.getByRole('cell').first()).toHaveText('1.185,3 kcal');
  await expect(kcal.getByRole('cell').last()).toHaveText('2.438,6 kcal');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});
