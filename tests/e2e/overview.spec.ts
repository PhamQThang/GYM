import { expect, test, type Page } from '@playwright/test';
import type { PersonalTrackerBackup } from '../../src/features/tracker/api/personal-tracker';
import type { WorkoutScheduleMode } from '../../src/features/tracker/model/types';
import {
  applyMealAction,
  buildDailyPlan,
  mealGrams
} from '../../src/features/nutrition/model/meal-planning';
import { createPersonalMealPrep } from '../../src/features/nutrition/model/meal-prep';
import { mockTracker, owner } from './tracker-fixture';

const fixedTime = new Date('2026-12-09T05:00:00Z');
const flags = { is_system: false, is_modified: true };
const names = ['Push', 'Pull', 'Chân'];

function overviewFixture(
  scheduleMode: WorkoutScheduleMode
): PersonalTrackerBackup {
  return {
    app: 'PULSE',
    schema_version: 1,
    exported_at: fixedTime.toISOString(),
    data: {
      user: {
        id: owner,
        name: 'Người thử',
        soundEnabled: false,
        current_weight: 0,
        target_weight: 0,
        target_calories: 0,
        target_protein: 0,
        target_carbs: 0,
        target_fat: 0
      },
      programs: [
        {
          ...flags,
          id: 'program',
          name: 'Giáo án cá nhân',
          phase: '',
          description: '',
          schedule_mode: scheduleMode
        }
      ],
      activeProgramId: 'program',
      workoutDays: names.map((name, i) => ({
        ...flags,
        id: 'day-' + i,
        program_id: 'program',
        name,
        day_of_week: [1, 3, 5][i]!,
        is_active: true,
        order_index: i,
        focus: '',
        notes: ''
      })),
      workoutExercises: names.map((_, i) => ({
        ...flags,
        id: 'slot-' + i,
        workout_day_id: 'day-' + i,
        exercise_id: 'exercise-' + i,
        order_index: 0,
        planned_sets: 1,
        rep_range_min: 8,
        rep_range_max: 10,
        rest_seconds: 0,
        notes: ''
      })),
      exercises: ['Đẩy ngực', 'Kéo lưng', 'Squat'].map((name, i) => ({
        ...flags,
        id: 'exercise-' + i,
        name,
        primary_muscle: 'Toàn thân',
        secondary_muscles: [],
        type: 'Machine'
      })),
      workoutHistory: [
        {
          id: 'friday',
          user_id: owner,
          workout_day_id: 'day-2',
          workout_day_name: 'Chân đã tập',
          start_time: '2026-12-04T05:00:00Z',
          end_time: '2026-12-04T05:10:00Z',
          status: 'COMPLETED',
          total_volume: 480
        }
      ],
      setHistory: [
        {
          id: 'friday-set',
          session_id: 'friday',
          workout_exercise_id: 'slot-2',
          set_number: 1,
          weight: 60,
          reps: 8,
          status: 'COMPLETED'
        }
      ],
      workoutScheduleOverrides: [],
      nutritionPlan: { setup: null, days: {}, portions: [] },
      foods: [],
      mealTemplates: [],
      meals: [],
      mealItems: [],
      weightLogs: [],
      waterLogs: {},
      activeSession: null,
      activeSets: [],
      restTimerActive: false,
      restTimerSeconds: 0,
      restTimerEndsAt: null
    }
  };
}

async function finishWorkout(page: Page) {
  await page
    .getByRole('spinbutton', { name: 'Khối lượng (kg) cho hiệp 1' })
    .fill('40');
  await page
    .getByRole('button', { name: 'Hoàn thành hiệp 1', exact: true })
    .click();
  await page.getByRole('button', { name: 'Kết Thúc Tập' }).click();
  await expect(
    page.getByRole('heading', { name: 'Tổng kết buổi tập' })
  ).toBeVisible();
}

test('xem trước, dời, hủy và tập bù một buổi theo thứ', async ({
  context,
  page
}) => {
  const api = await mockTracker(context, {
    initial: overviewFixture('weekly')
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/');
  const schedule = page.getByRole('region', { name: 'Lịch tập' });
  const upcoming = schedule.getByRole('region', { name: 'Lịch sắp tới' });
  const preview = schedule.getByRole('region', { name: 'Lịch nếu dời' });
  const edit = schedule.getByRole('button', { name: 'Dời Push', exact: true });
  await expect(schedule).toContainText('Chân đã tập');
  await expect(edit).toBeVisible();
  await edit.click();
  await schedule.getByLabel('Ngày tập mới').fill('2026-12-08');
  await expect(
    schedule.getByRole('button', { name: 'Xác nhận dời' })
  ).toBeDisabled();
  await schedule.getByLabel('Ngày tập mới').fill('2026-12-25');
  await expect(
    preview.getByRole('listitem').filter({ hasText: '25/12' })
  ).toHaveText([/25\/12.*Push/, /25\/12.*Chân/]);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);
  expect(api.current()?.data.workoutScheduleOverrides).toEqual([]);
  await schedule.getByRole('button', { name: 'Xác nhận dời' }).click();
  await expect(edit).toBeHidden();
  await expect
    .poll(() => api.current()?.data.workoutScheduleOverrides)
    .toEqual([
      {
        workout_day_id: 'day-0',
        from_date: '2026-12-07',
        to_date: '2026-12-25'
      }
    ]);
  await page.reload();
  await expect(upcoming.getByText('Đã dời', { exact: false })).toBeVisible();
  await upcoming.getByRole('button', { name: 'Hủy dời Push' }).click();
  await expect(edit).toBeVisible();
  await expect
    .poll(() => api.current()?.data.workoutScheduleOverrides)
    .toEqual([]);

  await edit.click();
  await schedule.getByLabel('Ngày tập mới').fill('2026-12-09');
  await schedule.getByRole('button', { name: 'Xác nhận dời' }).click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);
  await upcoming.getByRole('button', { name: 'Tập Push', exact: true }).click();
  await finishWorkout(page);
  await expect
    .poll(() => api.current()?.data.workoutHistory.at(-1)?.workout_day_id)
    .toBe('day-0');
  await page.goto('/');
  await expect(schedule).toContainText('Buổi gần nhất đã hoàn thành');
  await expect(
    upcoming.getByRole('button', { name: 'Tập Push', exact: true })
  ).toBeHidden();
  await expect(
    upcoming.getByRole('button', { name: 'Tập Pull', exact: true })
  ).toBeVisible();
  await upcoming.getByRole('button', { name: 'Tập Pull', exact: true }).click();
  await finishWorkout(page);
  await expect
    .poll(() => api.current()?.data.workoutHistory.at(-1)?.workout_day_id)
    .toBe('day-1');
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Đã tập hôm nay' }).first()
  ).toBeDisabled();
  await expect(page.getByText('Ngày Nghỉ', { exact: true })).toBeHidden();
  await expect(
    page.getByRole('region', { name: 'Tổng kết tuần' })
  ).toContainText('2 buổi hoàn thành');

  await page.goto('/workout');
  const pull = page.getByRole('button', { name: /Pull/ });
  await expect(pull).toBeEnabled();
  await expect(pull.getByText('Lịch hôm nay')).toBeHidden();

  await page.goto('/workout/program');
  await page.getByText('Dời một buổi tập', { exact: true }).click();
  await page.getByLabel('Buổi cần dời').selectOption('day-1');
  await page.getByLabel('Ngày gốc').fill('2026-12-09');
  await page.getByLabel('Ngày tập mới').fill('2026-12-11');
  await page.getByRole('button', { name: 'Lưu lịch dời' }).click();
  await expect(page.getByRole('alert')).toContainText('Buổi đã ghi');
  expect(
    api
      .current()
      ?.data.workoutScheduleOverrides.some(
        (entry) => entry.workout_day_id === 'day-1'
      )
  ).toBe(false);
});

test('giữ buổi kế tiếp qua ngày nghỉ và chỉ tiến xoay vòng sau khi lưu', async ({
  context,
  page
}) => {
  const api = await mockTracker(context, {
    initial: overviewFixture('rotation')
  });
  await page.clock.setFixedTime(new Date('2026-12-08T05:00:00Z'));
  await page.goto('/');
  const schedule = page.getByRole('region', { name: 'Lịch tập' });
  const rotation = schedule.getByRole('region', {
    name: 'Thứ tự tập tiếp theo'
  });
  await expect(rotation.getByRole('listitem').first()).toContainText('Push');
  await expect(schedule.getByRole('button', { name: /Dời/ })).toHaveCount(0);
  await page.clock.setFixedTime(fixedTime);
  await page.reload();
  await expect(rotation.getByRole('listitem').first()).toContainText('Push');
  await page.getByRole('button', { name: 'Bắt Đầu Push', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Hoàn thành hiệp 1', exact: true })
  ).toBeVisible();
  await expect
    .poll(() => api.current()?.data.activeSession?.status)
    .toBe('IN_PROGRESS');
  await page.goto('/');
  await expect(rotation.getByRole('listitem').first()).toContainText('Push');
  await expect(api.current()?.data.workoutHistory).toHaveLength(1);
  await page
    .getByRole('button', { name: 'Tiếp tục buổi tập', exact: true })
    .first()
    .click();
  await finishWorkout(page);
  await expect.poll(() => api.current()?.data.workoutHistory.length).toBe(2);
  await page.goto('/');
  await expect(rotation.getByRole('listitem').first()).toContainText('Pull');
  expect(api.current()?.data.workoutScheduleOverrides).toEqual([]);
});

test('tổng kết tuần hiển thị buổi tập, reps ở cùng mức tạ và tiến độ ghi bữa', async ({
  context,
  page
}) => {
  const backup = overviewFixture('weekly');
  const monday = '2026-12-07';
  const wednesday = '2026-12-09';
  const mondayTime = monday + 'T05:00:00Z';
  backup.data.workoutHistory.push({
    ...backup.data.workoutHistory[0]!,
    id: 'monday',
    start_time: mondayTime,
    end_time: monday + 'T05:30:00Z'
  });
  backup.data.setHistory.push({
    ...backup.data.setHistory[0]!,
    id: 'monday-set',
    session_id: 'monday',
    reps: 10
  });
  backup.data.weightLogs = [
    { id: 'weight-prev', user_id: owner, date: '2026-12-06', weight: 74 },
    { id: 'weight-mon', user_id: owner, date: monday, weight: 72 },
    { id: 'weight-wed', user_id: owner, date: wednesday, weight: 71.5 }
  ];
  backup.data.nutritionPlan.setup = createPersonalMealPrep([]);
  const planned = buildDailyPlan(
    buildDailyPlan(backup.data, owner, monday),
    owner,
    wednesday
  );
  const [breakfast, lunch] = planned.meals;
  const logged = applyMealAction(planned, {
    type: 'eat',
    mealId: lunch!.id,
    key: 'monday-lunch',
    timestamp: mondayTime,
    portions: mealGrams(planned, lunch!.id)
  });
  const data = applyMealAction(logged, {
    type: 'close',
    mealId: breakfast!.id,
    status: 'SKIPPED'
  });
  const api = await mockTracker(context, {
    initial: { ...backup, schema_version: 2, data: { ...planned, ...data } }
  });
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/');
  const summary = page.getByRole('region', { name: 'Tổng kết tuần' });
  await expect(summary).toContainText('Từ 07/12 đến 09/12');
  await expect(summary).toContainText('1 buổi hoàn thành');
  await expect(summary).toContainText('Squat');
  await expect(summary).toContainText('60 kg · 8 → 10 reps');
  await expect(summary).toContainText('1/3 ngày có ghi món đã ăn');
  await expect(summary).toContainText('2/6 bữa theo kế hoạch đã xử lý');
  await expect(summary).toContainText('−0,5 kg');
  await expect(
    page.getByText('-0,5 kg tuần này', { exact: true })
  ).toBeVisible();

  const nutritionAction = page.getByRole('button', {
    name: 'Xem phần ăn còn lại'
  });
  const startAction = page.getByRole('button', {
    name: 'Bắt Đầu Pull',
    exact: true
  });
  const nutritionBox = (await nutritionAction.boundingBox())!;
  const startBox = (await startAction.boundingBox())!;
  const overlaps =
    nutritionBox.x < startBox.x + startBox.width &&
    startBox.x < nutritionBox.x + nutritionBox.width &&
    nutritionBox.y < startBox.y + startBox.height &&
    startBox.y < nutritionBox.y + nutritionBox.height;
  expect(overlaps).toBe(false);
  await nutritionAction.click();
  const meal = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Bữa sáng', exact: true })
  });
  await meal.getByRole('button', { name: 'Ăn đúng kế hoạch' }).click();
  await expect
    .poll(() =>
      api
        .current()
        ?.data.mealItems.some((item) => item.meal_id.endsWith(wednesday))
    )
    .toBe(true);
  await page.goto('/');
  await expect(summary).toContainText('2/3 ngày có ghi món đã ăn');
  await expect(summary).toContainText('3/6 bữa theo kế hoạch đã xử lý');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(1280);
});

test('hiển thị calo đã ăn khi mục tiêu bằng 0, kể cả sau khi tải lại', async ({
  context,
  page
}) => {
  const initial = overviewFixture('weekly');
  initial.data.mealTemplates.push({
    ...flags,
    id: 'breakfast-template',
    user_id: owner,
    name: 'Bữa sáng',
    scheduled_time: '07:00',
    description: ''
  });
  initial.data.meals.push({
    id: 'breakfast',
    user_id: owner,
    date: '2026-12-09',
    template_id: 'breakfast-template',
    name: 'Bữa sáng',
    scheduled_time: '07:00',
    description: '',
    status: 'CONSUMED'
  });
  initial.data.mealItems.push({
    id: 'breakfast-item',
    meal_id: 'breakfast',
    name: 'Yến mạch',
    calories: 275,
    protein: 10,
    carbs: 43,
    fat: 7,
    logged_at: fixedTime.toISOString()
  });
  await mockTracker(context, { initial });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/');

  const card = page
    .locator('div')
    .filter({
      has: page.getByRole('heading', { name: 'Calo hàng ngày' }),
      hasText: 'Chưa đặt mục tiêu calo'
    })
    .last();
  const actualCalories = card.getByText('275', { exact: true });
  await expect(actualCalories).toBeVisible();
  await page.reload();

  await expect(actualCalories).toBeVisible();
  await expect(card.getByRole('progressbar')).toHaveCount(0);
  await expect(card).not.toContainText(/NaN|Infinity|KCAL CÒN LẠI/);
});

test('tổng kết tuần mới có trạng thái trống khi chưa đủ dữ liệu', async ({
  context,
  page
}) => {
  const initial = overviewFixture('weekly');
  initial.data.workoutHistory = [];
  initial.data.setHistory = [];
  initial.data.user.target_calories = 500;
  initial.data.weightLogs = [
    { id: 'one-weight', user_id: owner, date: '2026-12-09', weight: 72 }
  ];
  await mockTracker(context, { initial });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/');
  const summary = page.getByRole('region', { name: 'Tổng kết tuần' });
  await expect(summary).toContainText('0 buổi hoàn thành');
  await expect(summary).toContainText('Chưa ghi nhận tăng reps ở cùng mức tạ');
  await expect(summary).toContainText('0/3 ngày có ghi món đã ăn');
  await expect(summary.getByText('Cân nặng trong tuần')).toBeHidden();
  await expect(
    page.getByText('500 KCAL CÒN LẠI', { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText('Thặng dư năng lượng', { exact: true })
  ).toBeHidden();
  await expect(
    page.getByRole('region', { name: 'Buổi chưa ghi theo lịch' })
  ).toContainText('Chưa thấy buổi nào bị lỡ');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);
});

test.describe('múi giờ thiết bị khác Việt Nam', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });
  test('cập nhật lịch, đầu trang và tuần mới qua nửa đêm Việt Nam', async ({
    context,
    page
  }) => {
    await mockTracker(context, { initial: overviewFixture('weekly') });
    await page.clock.install({ time: new Date('2026-12-13T16:50:00Z') });
    await page.goto('/');
    const summary = page.getByRole('region', { name: 'Tổng kết tuần' });
    const upcoming = page.getByRole('region', { name: 'Lịch sắp tới' });
    await expect(summary).toContainText('Từ 07/12 đến 13/12');
    await expect(
      page.getByRole('banner').getByText(/Chủ Nhật, 13 Th12/)
    ).toBeVisible();
    await expect(
      upcoming.getByRole('button', { name: 'Tập Push' })
    ).toBeHidden();
    await page.clock.fastForward(10 * 60 * 1000);
    await expect(summary).toContainText('Từ 14/12 đến 14/12');
    await expect(
      page.getByRole('banner').getByText(/Thứ Hai, 14 Th12/)
    ).toBeVisible();
    await expect(
      upcoming.getByRole('button', { name: 'Tập Push' })
    ).toBeVisible();
  });
});

test('tập lần đã dời trước khi cùng ngày có hai lần của một buổi', async ({
  context,
  page
}) => {
  const initial = overviewFixture('weekly');
  initial.data.workoutScheduleOverrides = [
    { workout_day_id: 'day-0', from_date: '2026-12-07', to_date: '2026-12-14' }
  ];
  const api = await mockTracker(context, { initial });
  await page.clock.setFixedTime(new Date('2026-12-14T05:00:00Z'));
  await page.goto('/');
  const upcoming = page.getByRole('region', { name: 'Lịch sắp tới' });
  const todayRows = upcoming.getByRole('listitem').filter({ hasText: '14/12' });
  await expect(todayRows).toHaveCount(2);
  await expect(todayRows.getByRole('button', { name: 'Tập Push' })).toHaveCount(
    1
  );
  await expect(todayRows.first()).toContainText('Đã dời');
  await todayRows.first().getByRole('button', { name: 'Tập Push' }).click();
  await finishWorkout(page);
  await expect
    .poll(() => api.current()?.data.workoutHistory.at(-1)?.workout_day_id)
    .toBe('day-0');
  await page.goto('/');
  await expect(todayRows).toHaveCount(1);
  await expect(
    todayRows.getByRole('button', { name: 'Tập Push' })
  ).toBeVisible();
});

test('giữ chỉ báo focus khi dùng bàn phím với điều hướng trên điện thoại', async ({
  context,
  page
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await mockTracker(context, { initial: overviewFixture('weekly') });
  await page.goto('/');

  const navigation = page.getByRole('navigation', { name: 'Điều hướng phụ' });
  const workout = navigation.getByRole('link', { name: 'Tập Luyện' });
  await navigation.getByRole('link', { name: 'Tổng Quan' }).focus();
  await page.keyboard.press('Tab');
  await expect(workout).toBeFocused();
  await expect(workout).toHaveCSS('outline-style', 'solid');

  await page.keyboard.press('Enter');
  await expect(workout).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL('/workout');
});

test('đổi giao diện sáng và tối bằng một lần bấm và giữ lựa chọn sau khi tải lại', async ({
  context,
  page
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await mockTracker(context, { initial: overviewFixture('weekly') });
  await page.goto('/');

  const toLight = page.getByRole('button', {
    name: 'Chuyển sang giao diện sáng'
  });
  const toDark = page.getByRole('button', {
    name: 'Chuyển sang giao diện tối'
  });
  const body = page.locator('body');
  await expect(toDark).toBeVisible();
  await expect(body).toHaveCSS('background-color', 'rgb(244, 241, 235)');

  await toDark.click();
  await expect(toLight).toBeVisible();
  await expect(body).toHaveCSS('background-color', 'rgb(34, 33, 31)');
  await expect(
    page.getByText('Đã đổi sang giao diện tối.', { exact: true })
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Điều hướng phụ' })
    .getByRole('link', { name: 'Dinh Dưỡng' })
    .click();
  await expect(page).toHaveURL('/nutrition');
  await page.reload();
  await expect(toLight).toBeVisible();
  await expect(body).toHaveCSS('background-color', 'rgb(34, 33, 31)');

  await toLight.press('Space');
  await expect(body).toHaveCSS('background-color', 'rgb(244, 241, 235)');
  await page.reload();
  await expect(toDark).toBeVisible();
  await expect(body).toHaveCSS('background-color', 'rgb(244, 241, 235)');
});

test('đăng xuất từ cuối trang cài đặt thay vì từ đầu trang', async ({
  context,
  page
}) => {
  await mockTracker(context, { initial: overviewFixture('weekly') });
  await page.goto('/');

  const navigation = page.getByRole('navigation', { name: 'Điều hướng phụ' });
  const signOut = page.getByRole('button', { name: 'Đăng xuất', exact: true });
  await expect(navigation).toBeVisible();
  await expect(signOut).toHaveCount(0);
  await expect(
    page.getByText('Đã đồng bộ Supabase', { exact: true })
  ).toHaveCount(0);

  await navigation.getByRole('link', { name: 'Cài Đặt' }).click();
  const account = page.getByRole('region', { name: 'Tài khoản' });
  await expect(
    account.getByRole('button', { name: 'Đăng xuất' })
  ).toBeVisible();
  await expect(page.getByRole('main').getByRole('button').last()).toHaveText(
    'Đăng xuất'
  );

  await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/auth/v1/logout' &&
        response.request().method() === 'POST'
    ),
    signOut.click()
  ]);
  await expect(page).toHaveURL('/login');
  await expect(
    page.getByRole('button', { name: 'Tiếp tục với Google' })
  ).toBeVisible();
  await expect(page.getByText('Đã đăng xuất.', { exact: true })).toBeVisible();
});

test('nhập bù từ Tổng quan rồi sửa cùng ngày ở Tiến độ và giữ cân mới nhất', async ({
  context,
  page
}) => {
  const initial = overviewFixture('weekly');
  initial.data.user.current_weight = 76.4;
  initial.data.weightLogs = [
    { id: 'recent', date: '2026-12-09', user_id: owner, weight: 76.4 }
  ];
  const api = await mockTracker(context, { initial });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/');
  for (const [button, weight] of [
    ['Ghi Nhận Cân Nặng', 77],
    ['Ghi Cân Nặng', 78]
  ] as const) {
    await page.getByRole('button', { name: button, exact: true }).click();
    const date = page.getByLabel('Ngày cân', { exact: true });
    await expect(date).toHaveValue('2026-12-09');
    await expect(date).toHaveAttribute('max', '2026-12-09');
    await date.fill('2026-12-07');
    await page.getByLabel('Cân nặng theo kg').fill(String(weight));
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect
      .poll(() =>
        api.current()?.data.weightLogs.map((log) => [log.date, log.weight])
      )
      .toEqual([
        ['2026-12-07', weight],
        ['2026-12-09', 76.4]
      ]);
    if (weight === 77) await page.goto('/progress');
    else await page.reload();
    await expect(page.getByText('76.4', { exact: true }).first()).toBeVisible();
    await expect(
      page.getByText(weight.toFixed(1), { exact: true }).first()
    ).toBeVisible();
    await expect(page.locator('.recharts-line-curve').first()).toBeVisible();
  }
});

test('lọc biểu đồ theo ngày cân sau khi nhập bù và tải lại', async ({
  context,
  page
}) => {
  const initial = overviewFixture('weekly');
  initial.data.user.current_weight = 76.4;
  initial.data.weightLogs = [
    { id: 'before', date: '2026-11-29', user_id: owner, weight: 80 },
    { id: 'month', date: '2026-11-30', user_id: owner, weight: 79 },
    { id: 'week', date: '2026-12-25', user_id: owner, weight: 77 },
    { id: 'today', date: '2026-12-31', user_id: owner, weight: 76.4 }
  ];
  const api = await mockTracker(context, { initial });
  await page.clock.setFixedTime(new Date('2026-12-30T18:30:00Z'));
  await page.goto('/progress');
  await page.getByRole('button', { name: 'Ghi Cân Nặng', exact: true }).click();
  await page.getByLabel('Ngày cân', { exact: true }).fill('2026-12-17');
  await page.getByLabel('Cân nặng theo kg').fill('78.6');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect
    .poll(
      () =>
        api.current()?.data.weightLogs.find((log) => log.date === '2026-12-17')
          ?.weight
    )
    .toBe(78.6);
  await page.reload();

  const filters = page.getByRole('group', { name: 'Khoảng ngày cân' });
  const ticks = page
    .locator('.recharts-wrapper')
    .filter({ has: page.locator('.recharts-line-curve') })
    .locator('.recharts-cartesian-axis-tick-value');
  await filters.getByRole('button', { name: '7 ngày' }).click();
  await expect(ticks).toHaveText(['25 Th12', '31 Th12']);
  await filters.getByRole('button', { name: '15 ngày' }).click();
  await expect(ticks).toHaveText(['17 Th12', '25 Th12', '31 Th12']);
  await filters.getByRole('button', { name: '1 tháng' }).click();
  await expect(ticks).toHaveText(['30 Th11', '17 Th12', '25 Th12', '31 Th12']);

  await filters.getByRole('button', { name: 'Tùy chọn' }).click();
  const start = page.getByLabel('Từ ngày');
  const end = page.getByLabel('Đến ngày');
  await start.fill('2026-11-30');
  await end.fill('2026-12-17');
  await expect(ticks).toHaveText(['30 Th11', '17 Th12']);
  await start.fill('2026-12-17');
  await expect(
    page.getByText('Cần tối thiểu 2 lần cân để hiển thị biểu đồ')
  ).toBeVisible();
  await expect(page.getByText(/78\.6 kg/)).toBeVisible();
  await start.fill('2026-12-18');
  await expect(page.getByRole('alert')).toContainText(
    'Ngày bắt đầu không được sau ngày kết thúc.'
  );
  await end.fill('2026-12-24');
  await expect(
    page.getByText('Chưa có lần cân nào trong khoảng này.')
  ).toBeVisible();
  await expect(page.locator('.recharts-line-curve')).toHaveCount(0);
  await expect(page.getByText('76.4', { exact: true }).first()).toBeVisible();
});

test('hiện toast sau khi máy chủ xác nhận lần ghi cân nặng', async ({
  context,
  page
}) => {
  const api = await mockTracker(context, {
    initial: overviewFixture('weekly')
  });
  let allowSave!: () => void;
  const saveGate = new Promise<void>((resolve) => {
    allowSave = resolve;
  });
  await page.route('**/rest/v1/personal_tracker_states*', async (route) => {
    if (route.request().method() === 'PATCH') await saveGate;
    await route.fallback();
  });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/');

  const saved = page.getByText('Đã lưu thay đổi.', { exact: true });
  const logWeight = page.getByRole('button', { name: 'Ghi Nhận Cân Nặng' });
  await expect(logWeight).toBeVisible();
  await expect(saved).toHaveCount(0);
  await logWeight.click();
  await page.getByRole('spinbutton', { name: 'Cân nặng theo kg' }).fill('76.4');
  try {
    await Promise.all([
      page.waitForRequest(
        (request) =>
          request.method() === 'PATCH' &&
          new URL(request.url()).pathname === '/rest/v1/personal_tracker_states'
      ),
      page.getByRole('button', { name: 'Lưu', exact: true }).click()
    ]);
    await expect(saved).toHaveCount(0);
  } finally {
    allowSave();
  }

  await expect(saved).toBeVisible();
  expect(api.current()?.data.weightLogs.at(-1)?.weight).toBe(76.4);
});

test('xác nhận tạo tệp sao lưu trong Cài đặt', async ({ context, page }) => {
  await mockTracker(context, { initial: overviewFixture('weekly') });
  await page.goto('/settings');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Sao Lưu/ }).click()
  ]);
  expect(download.suggestedFilename()).toMatch(/^PULSE_backup_.*\.json$/);
  await expect(
    page.getByText('Đã tạo tệp sao lưu.', { exact: true })
  ).toBeVisible();
});

test('xác nhận tạo tệp CSV cân nặng trong Tiến độ', async ({
  context,
  page
}) => {
  const initial = overviewFixture('weekly');
  initial.data.weightLogs = [
    { id: 'weight-demo', user_id: owner, date: '2026-12-08', weight: 76.4 }
  ];
  await mockTracker(context, { initial });
  await page.goto('/progress');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Xuất File CSV' }).click()
  ]);
  expect(download.suggestedFilename()).toMatch(/^PULSE_Weight_.*\.csv$/);
  await expect(
    page.getByText('Đã tạo tệp lịch sử cân nặng.', { exact: true })
  ).toBeVisible();
});

test('cộng nước hôm nay từ Tổng quan và Dinh dưỡng sau khi xem ngày khác', async ({
  page,
  context
}) => {
  const initial = overviewFixture('weekly');
  initial.data.waterLogs = { '2026-12-08': 500, '2026-12-09': 250 };
  const api = await mockTracker(context, { initial });
  await page.clock.setFixedTime(new Date('2026-12-08T17:30:00Z'));
  await page.goto('/nutrition');
  await page.getByLabel('Ngày dinh dưỡng').fill('2026-12-08');
  const water = page.getByRole('region', { name: 'Nhật ký nước' });
  const nav = page.getByRole('navigation', { name: 'Điều hướng phụ' });
  await expect(water).toContainText('500 / 4.000 ml');
  await nav.getByRole('link', { name: 'Tổng Quan' }).click();
  await expect(water).toContainText('250 / 4.000 ml');
  await water.getByRole('button', { name: '+500 ml' }).click();
  await expect(water).toContainText('750 / 4.000 ml');
  await nav.getByRole('link', { name: 'Dinh Dưỡng' }).click();
  await expect(water).toContainText('750 / 4.000 ml');
  await water.getByRole('button', { name: '+250 ml' }).click();
  await expect
    .poll(() => api.current()?.data.waterLogs)
    .toEqual({ '2026-12-08': 500, '2026-12-09': 1000 });
  await nav.getByRole('link', { name: 'Tổng Quan' }).click();
  await page.reload();
  await expect(water).toContainText('1.000 / 4.000 ml');
});

for (const width of [390, 1280]) {
  test(
    'theo hệ thống và giữ màu thẻ nhất quán ở ' + width + 'px',
    async ({ page, context }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: 'dark' });
      await mockTracker(context, { initial: overviewFixture('weekly') });
      await page.goto('/settings');
      const system = page.getByRole('radio', { name: 'Theo hệ thống' });
      const root = page.locator('html');
      await system.check();
      await expect(root).toHaveAttribute('data-theme', 'dark');
      await page.reload();
      await expect(system).toBeChecked();
      await page.emulateMedia({ colorScheme: 'light' });
      await expect(root).toHaveAttribute('data-theme', 'light');
      await page.emulateMedia({ colorScheme: 'dark' });
      await expect(root).toHaveAttribute('data-theme', 'dark');
      for (const path of ['/', '/progress', '/nutrition']) {
        await page.goto(path);
        const surface = page.locator('main .panel-surface').first();
        await expect(surface).toHaveCSS('background-color', 'rgb(44, 42, 39)');
        await expect(page.locator('body')).toHaveCSS(
          'background-color',
          'rgb(34, 33, 31)'
        );
        await page.emulateMedia({ colorScheme: 'light' });
        await expect(surface).toHaveCSS(
          'background-color',
          'rgb(255, 253, 249)'
        );
        await expect(
          page.getByRole('button', { name: 'Chuyển sang giao diện tối' })
        ).toBeVisible();
        await page.emulateMedia({ colorScheme: 'dark' });
      }
      await page.goto('/settings');
      const light = page.getByRole('radio', { name: 'Sáng', exact: true });
      await light.check();
      await page.reload();
      await expect(light).toBeChecked();
      await expect(root).toHaveAttribute('data-theme', 'light');
      await page
        .getByRole('button', { name: 'Chuyển sang giao diện tối' })
        .click();
      await expect(
        page.getByRole('radio', { name: 'Tối', exact: true })
      ).toBeChecked();
      await page.emulateMedia({ colorScheme: 'light' });
      await page.reload();
      await expect(root).toHaveAttribute('data-theme', 'dark');
    }
  );
}
