import { expect, test, type Page } from '@playwright/test';
import { mockTracker } from './tracker-fixture';

test.use({ hasTouch: true, isMobile: true });

async function checkWidth(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
}

test('sửa mẫu 3 buổi trên điện thoại, lưu, tải lại rồi tập đúng bài đã chọn', async ({
  page,
  context
}) => {
  const api = await mockTracker(context);
  await page.goto('/workout');
  await page.getByRole('button', { name: 'Gợi ý giáo án' }).tap();
  await expect(page.getByRole('radio', { name: '3 buổi' })).toBeChecked();
  await page.getByRole('radio', { name: 'Tăng cơ' }).tap();
  await page.getByRole('radio', { name: 'Tạ đơn', exact: true }).tap();
  await page.getByRole('button', { name: 'Xem gợi ý' }).tap();
  await expect(
    page.getByRole('heading', { name: 'Tăng cơ · 3 buổi' })
  ).toBeVisible();
  await page.getByText('Dumbbell Squat', { exact: true }).first().tap();
  const change = page.getByRole('combobox', { name: 'Đổi bài' });
  await expect(change.locator('option')).toHaveCount(2);
  await change.selectOption({ label: 'Plie Dumbbell Squat' });
  const sets = page.getByRole('spinbutton', { name: 'Số hiệp' });
  await sets.fill('4');
  const min = page.getByRole('spinbutton', { name: 'Ít nhất' });
  await min.fill('15');
  const save = page.getByRole('button', { name: 'Lưu giáo án', exact: true });
  const start = page.getByRole('button', { name: 'Lưu và bắt đầu buổi 1' });
  await expect(save).toBeDisabled();
  await expect(start).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('tối thiểu');
  await min.fill('6');
  await page.getByRole('spinbutton', { name: 'Nhiều nhất' }).fill('9');
  await checkWidth(page);
  await page.getByRole('button', { name: /Toàn thân B/ }).tap();
  await expect(
    page.getByText('Dumbbell Lunges', { exact: true }).first()
  ).toBeVisible();
  await page.getByRole('button', { name: /Toàn thân A/ }).tap();
  await expect(
    page.getByText('4 hiệp × 6–9 lần', { exact: false }).first()
  ).toBeVisible();
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Đổi lựa chọn' }).tap();
  await expect(
    page.getByText('Plie Dumbbell Squat', { exact: true }).first()
  ).toBeVisible();
  expect(api.current()?.data.programs).toHaveLength(0);
  await save.tap();
  await expect.poll(() => api.current()?.data.programs.length).toBe(1);
  const saved = api.current()!.data;
  expect(saved.activeSession).toBeNull();
  expect(saved.workoutDays.map((day) => day.name)).toEqual([
    'Toàn thân A',
    'Toàn thân B',
    'Toàn thân C'
  ]);
  expect(saved.workoutExercises[0]).toMatchObject({
    exercise_id: 'ex-freedb-Plie_Dumbbell_Squat',
    planned_sets: 4,
    rep_range_min: 6,
    rep_range_max: 9
  });
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Plie Dumbbell Squat' })
  ).toBeVisible();
  await page.getByRole('link', { name: /Bắt đầu/i, exact: true }).tap();
  await page.getByRole('button', { name: /Toàn thân A/ }).tap();
  await expect(
    page.getByRole('heading', { name: 'Plie Dumbbell Squat' })
  ).toBeVisible();
  await expect(page.getByText('Mục Tiêu: 6-9 Reps')).toBeVisible();
  await expect
    .poll(() =>
      api
        .current()
        ?.data.activeSets.filter(
          (set) => set.workout_exercise_id === saved.workoutExercises[0]!.id
        )
        .map((set) => set.reps)
    )
    .toEqual([9, 9, 9, 9]);
});

test('lưu và bắt đầu chỉ tạo một giáo án, giữ buổi tập khi tải lại', async ({
  page,
  context
}) => {
  const api = await mockTracker(context);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/workout/program');
  await page.getByRole('radio', { name: 'Không có dụng cụ' }).tap();
  await page.getByRole('button', { name: 'Xem gợi ý' }).tap();
  await page.getByText('Bodyweight Squat', { exact: true }).first().tap();
  await page
    .getByRole('combobox', { name: 'Đổi bài' })
    .selectOption({ label: 'Bodyweight Walking Lunge' });
  await page.getByRole('spinbutton', { name: 'Số hiệp' }).fill('5');
  await checkWidth(page);
  await page
    .getByRole('button', { name: 'Lưu và bắt đầu buổi 1' })
    .evaluate((el) => {
      (el as HTMLButtonElement).click();
      (el as HTMLButtonElement).click();
    });
  await expect(page).toHaveURL('/workout');
  await expect.poll(() => api.current()?.data.activeSession?.id).toBeTruthy();
  const saved = api.current()!.data;
  expect(saved.programs).toHaveLength(1);
  expect(saved.activeSession?.workout_day_id).toBe(saved.workoutDays[0]!.id);
  expect(saved.workoutExercises[0]).toMatchObject({
    exercise_id: 'ex-freedb-Bodyweight_Walking_Lunge',
    planned_sets: 5
  });
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Bodyweight Walking Lunge' })
  ).toBeVisible();
  expect(api.current()?.data.activeSession?.id).toBe(saved.activeSession?.id);
});

test('không đổi dụng cụ ngầm và thử lại sau khi mất mạng chỉ lưu một lần', async ({
  page,
  context
}) => {
  const api = await mockTracker(context);
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('/workout/program');
  const preview = page.getByRole('button', { name: 'Xem gợi ý' });
  await expect(preview).toBeVisible();
  const initial = api.current()!;
  initial.data.exercises.push({
    id: 'ex-freedb-Stiff-Legged_Dumbbell_Deadlift',
    name: 'Stiff-Legged Dumbbell Deadlift',
    is_system: true,
    is_modified: true,
    is_active: false,
    primary_muscle: 'Đùi sau',
    secondary_muscles: [],
    type: 'Tạ đơn',
    equipment: 'Tạ đơn'
  });
  api.publish(initial);
  await page.reload();
  await page.getByRole('radio', { name: 'Tạ đơn', exact: true }).check();
  await preview.press('Enter');
  await expect(page.getByText(/Thư viện chưa có đủ bài/)).toBeVisible();
  expect(api.current()?.data.programs).toHaveLength(0);
  await page.getByRole('radio', { name: 'Máy và tạ ở phòng gym' }).check();
  await page.getByRole('radio', { name: '3 buổi' }).press('ArrowRight');
  await expect(page.getByRole('radio', { name: '4 buổi' })).toBeChecked();
  await preview.press('Enter');
  const first = page.locator('summary').first();
  await first.press('Enter');
  const sets = page.getByRole('spinbutton', { name: 'Số hiệp' });
  await sets.fill('6');
  const swap = page.getByRole('combobox', { name: 'Đổi bài' });
  await swap.selectOption('ex-incline-smith');
  await expect(sets).toHaveValue('6');
  await swap.selectOption('ex-bench');
  await expect(sets).toHaveValue('6');
  api.blockWritesFrom(page);
  await page
    .getByRole('button', { name: 'Lưu giáo án', exact: true })
    .press('Enter');
  const retry = page.getByRole('button', { name: 'Thử lại' });
  await expect(retry).toBeVisible();
  expect(api.current()?.data.programs).toHaveLength(0);
  api.blockWritesFrom(null);
  await retry.click();
  await expect.poll(() => api.current()?.data.programs.length).toBe(1);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Barbell Bench Press' })
  ).toBeVisible();
  expect(api.current()?.data.workoutDays).toHaveLength(4);
  expect(api.current()?.data.workoutExercises[0]).toMatchObject({
    exercise_id: 'ex-bench',
    planned_sets: 6
  });
});

test('có thể bỏ gợi ý và tạo thủ công mà không ghi giáo án mẫu', async ({
  page,
  context
}) => {
  const api = await mockTracker(context);
  await page.goto('/workout/program');
  await page.getByRole('button', { name: 'Xem gợi ý' }).tap();
  await page.getByRole('button', { name: 'Đổi lựa chọn' }).tap();
  await page.getByRole('button', { name: 'Tạo giáo án thủ công' }).tap();
  await page.getByLabel('Tên giáo án').fill('Tự xếp lịch');
  await page.getByRole('button', { name: 'Lưu giáo án', exact: true }).tap();
  await expect
    .poll(() => api.current()?.data.programs.map((item) => item.name))
    .toEqual(['Tự xếp lịch']);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Tự xếp lịch' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Gợi ý giáo án' }).tap();
  await page.getByRole('button', { name: 'Về lịch trình' }).tap();
  await expect(
    page.getByRole('heading', { name: 'Tự xếp lịch' })
  ).toBeVisible();
});
