import { expect, test } from '@playwright/test';
import type { PersonalTrackerBackup } from '../../src/features/tracker/api/personal-tracker';
import type {
  WorkoutSession,
  WorkoutSet
} from '../../src/features/tracker/model/types';
import { mockTracker, owner } from './tracker-fixture';

const slotId = 'test-slot';
const exerciseId = 'test-smith';
const fallbackId = 'test-pec-deck';
const dayId = 'test-day';
const programId = 'test-program';
const fallbackName =
  'Ép ngực với máy Pec Deck có đệm tựa lưng và tay cầm điều chỉnh';
const fixedTime = new Date('2026-12-09T05:00:00Z');

function workoutFixture(): PersonalTrackerBackup {
  const flags = { is_system: false, is_modified: true };
  const sessions: WorkoutSession[] = [3, 4, 5, 6, 7, 8].map((date) => ({
    id: 'history-' + date,
    user_id: owner,
    workout_day_id: dayId,
    start_time: '2026-12-0' + date + 'T05:00:00Z',
    end_time: '2026-12-0' + date + 'T05:10:00Z',
    status: 'COMPLETED',
    total_volume: 0,
    ...(date === 7 && { exercise_substitutions: { [slotId]: fallbackId } })
  }));
  const sets: WorkoutSet[] = [
    { weight: 8.03, reps: 8 },
    { weight: 0, reps: 6 },
    { weight: 50, reps: 10 },
    { weight: 52.5, reps: 7 },
    { weight: 35, reps: 9, exercise_id: fallbackId },
    { weight: 50, reps: 8 }
  ].map((set, index) => ({
    ...set,
    id: 'historical-set-' + index,
    session_id: sessions[index]!.id,
    workout_exercise_id: slotId,
    set_number: 1,
    status: 'COMPLETED'
  }));
  return {
    app: 'PULSE',
    schema_version: 1,
    exported_at: fixedTime.toISOString(),
    data: {
      user: {
        id: owner,
        name: 'Người thử',
        current_weight: 0,
        target_weight: 0,
        weight_unit: 'kg',
        target_calories: 0,
        target_protein: 0,
        target_carbs: 0,
        target_fat: 0,
        energy_unit: 'kcal',
        soundEnabled: false
      },
      exercises: [
        { id: exerciseId, name: 'Đẩy ngực trên với máy Smith' },
        { id: fallbackId, name: fallbackName }
      ].map((exercise) => ({
        ...exercise,
        ...flags,
        primary_muscle: 'Ngực',
        secondary_muscles: [],
        type: 'Machine'
      })),
      programs: [
        {
          ...flags,
          id: programId,
          name: 'Giáo án thử',
          phase: '',
          description: ''
        }
      ],
      activeProgramId: programId,
      workoutDays: [
        {
          ...flags,
          id: dayId,
          program_id: programId,
          name: 'Push',
          day_of_week: 3,
          is_active: true,
          focus: '',
          notes: ''
        }
      ],
      workoutExercises: [
        {
          ...flags,
          id: slotId,
          workout_day_id: dayId,
          exercise_id: exerciseId,
          fallback_exercise_id: fallbackId,
          order_index: 0,
          planned_sets: 1,
          rep_range_min: 8,
          rep_range_max: 10,
          rest_seconds: 0,
          progression_increment_kg: 2.5,
          notes: ''
        }
      ],
      workoutHistory: sessions,
      setHistory: sets,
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

test('kết thúc buổi tập, tải lại tổng kết và xem đúng một bản ghi', async ({
  page,
  context
}) => {
  const initial = workoutFixture();
  initial.data.workoutExercises[0]!.planned_sets = 2;
  const api = await mockTracker(context, { initial });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout');
  await page.getByRole('button', { name: /Push/ }).click();
  await expect.poll(() => api.current()?.data.activeSession?.id).toBeTruthy();
  const sessionId = api.current()!.data.activeSession!.id;
  await page
    .getByRole('button', { name: 'Hoàn thành hiệp 1', exact: true })
    .click();
  api.blockWritesFrom(page);
  await page.getByRole('button', { name: 'Kết Thúc Tập' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Kết thúc buổi tập?' });
  await expect(confirmation).toContainText('Còn 1 hiệp chưa hoàn thành');
  await confirmation
    .getByRole('button', { name: 'Kết thúc', exact: true })
    .click();
  await expect(page).toHaveURL('/workout?summary=' + sessionId);
  await expect(
    page.getByRole('heading', { name: 'Tổng kết buổi tập' })
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu buổi tập' })).toHaveCount(
    0
  );
  await expect(page.getByText('Buổi tập đã đồng bộ lên Supabase.')).toHaveCount(
    0
  );
  await expect(page.getByText('1/2 hiệp theo kế hoạch')).toBeVisible();

  const retry = page.getByRole('button', { name: 'Thử lại' });
  await expect(retry).toBeVisible();
  api.blockWritesFrom(null);
  await retry.click();
  await expect(
    page.getByText('Buổi tập đã đồng bộ lên Supabase.')
  ).toBeVisible();
  expect(api.current()?.data.activeSession).toBeNull();
  expect(
    api.current()?.data.workoutHistory.filter((s) => s.id === sessionId)
  ).toHaveLength(1);
  expect(
    api.current()?.data.setHistory.filter((s) => s.session_id === sessionId)
  ).toMatchObject([{ weight: 50, reps: 8, status: 'COMPLETED' }]);

  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Tổng kết buổi tập' })
  ).toBeVisible();
  await expect(page.getByText('1/2 hiệp theo kế hoạch')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu buổi tập' })).toHaveCount(
    0
  );
  await page.getByRole('button', { name: 'Xem Lịch Sử' }).click();
  await expect(page).toHaveURL('/history');
  await expect(page.getByText('7 buổi tập trong tháng')).toBeVisible();
  await page
    .getByRole('button', { name: /Xem chi tiết/i })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { name: 'Đẩy ngực trên với máy Smith' })
  ).toBeVisible();
});

test('mở URL cũ và kết thúc bản nháp đang xem lại', async ({
  page,
  context
}) => {
  const initial = workoutFixture();
  const endTime = '2026-12-08T17:10:00.000Z';
  initial.data.activeSession = {
    id: 'legacy-review',
    user_id: owner,
    workout_day_id: dayId,
    start_time: '2026-12-08T16:55:00.000Z',
    end_time: endTime,
    status: 'REVIEWING',
    total_volume: 400
  };
  initial.data.activeSets = [
    {
      id: 'legacy-set',
      session_id: 'legacy-review',
      workout_exercise_id: slotId,
      set_number: 1,
      weight: 50,
      reps: 8,
      status: 'COMPLETED'
    }
  ];
  const api = await mockTracker(context, { initial });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout?summary=1');

  await expect(
    page.getByRole('spinbutton', { name: 'Khối lượng (kg) cho hiệp 1' })
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Kết Thúc Tập' }).click();
  await expect(page).toHaveURL('/workout?summary=legacy-review');
  await expect
    .poll(() => api.current()?.data.workoutHistory.at(-1))
    .toMatchObject({
      id: 'legacy-review',
      end_time: endTime,
      status: 'COMPLETED'
    });
});

test('chỉ đóng buổi tập rỗng khi xác nhận và bỏ qua URL tổng kết không có dữ liệu', async ({
  page,
  context
}) => {
  const api = await mockTracker(context, { initial: workoutFixture() });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout?summary=khong-ton-tai');
  await expect(page).toHaveURL('/workout');
  await page.getByRole('button', { name: /Push/ }).click();
  await expect
    .poll(() => api.current()?.data.activeSession?.status)
    .toBe('IN_PROGRESS');
  await page.goto('/workout?summary=1');
  await expect(page).toHaveURL('/workout');
  const finish = page.getByRole('button', { name: 'Kết Thúc Tập' });
  await finish.click();
  const confirmation = page.getByRole('dialog', { name: 'Kết thúc buổi tập?' });
  await expect(confirmation).toContainText('Chưa có hiệp nào hoàn thành');
  await confirmation.getByRole('button', { name: 'Tiếp tục tập' }).click();
  await expect(finish).toBeVisible();
  await finish.click();
  await confirmation
    .getByRole('button', { name: 'Kết thúc', exact: true })
    .click();
  await expect(page.getByRole('button', { name: /Push/ })).toBeVisible();
  await expect.poll(() => api.current()?.data.activeSession).toBeNull();
  await page.reload();
  await expect(page.getByRole('button', { name: /Push/ })).toBeVisible();
  expect(api.current()?.data.workoutHistory).toHaveLength(6);
  expect(api.current()?.data.setHistory).toHaveLength(6);
});

test.describe('lịch sử buổi dở theo giờ thiết bị', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('đổi trạng thái đúng ngày bắt đầu sau khi tải lại và tập qua nửa đêm', async ({
    page,
    context
  }) => {
    const initial = workoutFixture();
    initial.data.workoutHistory = [];
    initial.data.setHistory = [];
    initial.data.workoutExercises[0]!.planned_sets = 2;
    const api = await mockTracker(context, { initial });
    const startTime = new Date('2026-12-10T07:55:00.000Z');
    const endTime = new Date('2026-12-10T08:10:00.000Z');
    await page.clock.setFixedTime(startTime);

    await page.goto('/workout');
    await page.getByRole('button', { name: /Push/ }).click();
    await expect
      .poll(() => api.current()?.data.activeSession?.start_time)
      .toBe(startTime.toISOString());
    const sessionId = api.current()!.data.activeSession!.id;
    const nav = page.getByRole('navigation', { name: 'Điều hướng phụ' });
    const historyLink = nav.getByRole('link', { name: 'Lịch Sử' });
    const historyRows = page.getByRole('button', { name: /Xem chi tiết/i });
    const sessionCard = page.getByRole('article').filter({ has: historyRows });
    const startDay = page
      .getByRole('region', { name: 'Lịch tập theo tháng' })
      .getByRole('button', { name: /^09 tháng 12/ });
    await historyLink.click();
    await expect(
      page.getByRole('heading', { name: 'Lịch sử tập luyện' })
    ).toBeVisible();
    await expect(historyRows).toHaveCount(0);

    await nav.getByRole('link', { name: 'Tập Luyện' }).click();
    await page
      .getByRole('spinbutton', { name: 'Khối lượng (kg) cho hiệp 1' })
      .fill('40');
    await page
      .getByRole('button', { name: 'Hoàn thành hiệp 1', exact: true })
      .click();
    await expect
      .poll(() => api.current()?.data.activeSets[0]?.status)
      .toBe('COMPLETED');
    await historyLink.click();
    await expect(historyRows).toHaveCount(1);

    await page.clock.setFixedTime(endTime);
    await page.reload();
    await startDay.click();
    await expect(historyRows).toHaveCount(1);
    await expect(sessionCard).toContainText('Chưa hoàn thành');
    await expect(sessionCard).toContainText('400 kg');
    await expect(page.locator('main time')).toHaveAttribute(
      'datetime',
      '2026-12-09'
    );
    await expect(page.locator('main time')).toContainText('09');
    await historyRows.click();
    await expect(
      page.getByRole('heading', { name: 'Push', exact: true })
    ).toBeVisible();
    await expect(page.locator('main time')).toHaveAttribute(
      'datetime',
      '2026-12-09'
    );
    const recordedSets = page.getByRole('row').filter({ hasText: /Hiệp \d/ });
    await expect(recordedSets).toHaveCount(1);
    await expect(recordedSets).toContainText('40');

    await page.getByRole('link', { name: 'Tiếp tục buổi tập' }).click();
    await expect(
      page.getByRole('button', { name: 'Bỏ hoàn thành hiệp 1' })
    ).toBeVisible();
    expect(api.current()?.data.activeSession).toMatchObject({
      id: sessionId,
      start_time: startTime.toISOString()
    });
    await page.getByRole('button', { name: 'Kết Thúc Tập' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Kết thúc', exact: true })
      .click();
    await expect(page).toHaveURL('/workout?summary=' + sessionId);
    await expect
      .poll(() => api.current()?.data.workoutHistory)
      .toMatchObject([
        {
          id: sessionId,
          start_time: startTime.toISOString(),
          end_time: endTime.toISOString(),
          status: 'COMPLETED'
        }
      ]);
    await page.getByRole('button', { name: 'Xem Lịch Sử' }).click();
    await page.reload();
    await startDay.click();
    await expect(historyRows).toHaveCount(1);
    await expect(page.locator('main time')).toHaveAttribute(
      'datetime',
      '2026-12-09'
    );
    await expect(sessionCard).not.toContainText('Chưa hoàn thành');
    await expect(page.getByText('1 buổi tập trong tháng')).toBeVisible();
  });
});

test.describe('lịch sử theo tháng', () => {
  test.use({ viewport: { width: 320, height: 760 }, hasTouch: true });

  test('đổi tháng, chọn ngày và xem từng buổi bằng cảm ứng và bàn phím', async ({
    page,
    context
  }) => {
    const initial = workoutFixture();
    const saved: WorkoutSession = {
      ...initial.data.workoutHistory[0]!,
      id: 'same-day-saved',
      workout_day_name: 'Buổi sáng',
      start_time: '2026-12-09T03:00:00Z',
      end_time: '2026-12-09T03:20:00Z'
    };
    initial.data.workoutHistory.push(saved);
    initial.data.setHistory.push({
      ...initial.data.setHistory[0]!,
      id: 'same-day-set',
      session_id: saved.id,
      weight: 40,
      reps: 8
    });
    initial.data.activeSession = {
      id: 'same-day-active',
      user_id: owner,
      workout_day_id: dayId,
      workout_day_name: 'Buổi trưa',
      start_time: '2026-12-09T04:30:00Z',
      status: 'IN_PROGRESS',
      total_volume: 0,
      exercise_substitutions: { [slotId]: fallbackId }
    };
    initial.data.activeSets = [
      {
        ...initial.data.setHistory[0]!,
        id: 'same-day-active-set',
        session_id: 'same-day-active',
        weight: 30,
        reps: 9
      }
    ];
    await mockTracker(context, { initial });
    await page.clock.setFixedTime(fixedTime);
    await page.goto('/history');

    const calendar = page.getByRole('region', { name: 'Lịch tập theo tháng' });
    const day = (label: string) =>
      calendar.getByRole('button', {
        name: new RegExp('^' + label + ' tháng 12')
      });
    const workoutDetails = page.getByRole('button', { name: /Xem chi tiết/i });
    await expect(
      calendar.getByRole('heading', { name: 'Tháng 12 năm 2026' })
    ).toBeVisible();
    await expect(calendar.getByText('8 buổi tập trong tháng')).toBeVisible();
    await expect(day('09')).toHaveAccessibleName(
      /2 buổi tập.*chưa hoàn thành/i
    );
    await expect(workoutDetails).toHaveCount(2);
    await expect(page.getByText(fallbackName, { exact: true })).toBeVisible();
    await expect(page.getByText('30 kg × 9')).toBeVisible();
    await expect(page.getByText('40 kg × 8')).toBeVisible();
    await expect
      .poll(() =>
        page
          .locator('main')
          .evaluate((main) => main.scrollWidth - main.clientWidth)
      )
      .toBe(0);

    await day('05').tap();
    await expect(day('05')).toHaveAttribute('aria-pressed', 'true');
    await expect(workoutDetails).toHaveCount(1);
    const nextMonth = calendar.getByRole('button', { name: 'Tháng sau' });
    await nextMonth.tap();
    await expect(
      calendar.getByRole('heading', { name: 'Tháng 1 năm 2027' })
    ).toBeVisible();
    await expect(calendar.getByText('0 buổi tập trong tháng')).toBeVisible();
    await expect(
      page.getByText('Không có buổi tập nào trong ngày này.')
    ).toBeVisible();

    await calendar.getByRole('button', { name: 'Tháng trước' }).press('Enter');
    await expect(
      calendar.getByRole('heading', { name: 'Tháng 12 năm 2026' })
    ).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(nextMonth).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(day('01')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await expect(day('09')).toBeFocused();
    await expect(day('09')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(workoutDetails.first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('heading', { name: fallbackName })
    ).toBeVisible();
    await expect(
      page.getByRole('row', { name: /Hiệp 1.*30.*9/ })
    ).toBeVisible();
    const back = page.getByRole('button', { name: 'Quay Lại Lịch Sử' });
    await expect(back).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(day('09')).toHaveAttribute('aria-pressed', 'true');
    await expect(workoutDetails.first()).toBeFocused();
  });
});

test('đưa bài đã xong xuống cuối và giữ dữ liệu đang nhập khi mở lại', async ({
  page,
  context
}) => {
  const initial = workoutFixture();
  const firstExercise = initial.data.exercises[0]!;
  const firstSlot = initial.data.workoutExercises[0]!;
  const shoulderPress = {
    ...firstExercise,
    id: 'test-press',
    name: 'Đẩy vai với tạ đơn'
  };
  const tricepsPushdown = {
    ...firstExercise,
    id: 'test-pushdown',
    name: 'Kéo cáp tay sau'
  };
  initial.data.exercises.push(shoulderPress, tricepsPushdown);
  const nextSlot = {
    ...firstSlot,
    id: 'test-press-slot',
    exercise_id: shoulderPress.id,
    order_index: 1
  };
  initial.data.workoutExercises.push(nextSlot, {
    ...firstSlot,
    id: 'test-pushdown-slot',
    exercise_id: tricepsPushdown.id,
    order_index: 2
  });
  const api = await mockTracker(context, { initial });
  const planOrder = [
    firstExercise.name,
    shoulderPress.name,
    tricepsPushdown.name
  ];
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout');
  await page.getByRole('button', { name: /Push/ }).click();

  const headings = page.getByRole('heading', { level: 3 });
  const complete = page.getByRole('button', {
    name: 'Hoàn thành hiệp 1',
    exact: true
  });
  const weights = page.getByRole('spinbutton', {
    name: 'Khối lượng (kg) cho hiệp 1'
  });
  const reps = page.getByRole('spinbutton', {
    name: 'Số lần (reps) cho hiệp 1'
  });
  await expect(headings).toHaveText(planOrder);
  await complete.first().click();
  await expect(headings).toHaveText([
    shoulderPress.name,
    tricepsPushdown.name,
    firstExercise.name
  ]);

  await weights.first().fill('32.5');
  await reps.first().fill('7');
  await weights.first().fill('');
  await expect(weights.first()).toHaveAttribute('aria-invalid', 'true');
  await page
    .getByRole('button', { name: 'Bỏ hoàn thành hiệp 1', exact: true })
    .click();
  await expect(headings).toHaveText(planOrder);
  await expect(weights.nth(1)).toHaveValue('');
  await expect(weights.nth(1)).toHaveAttribute('aria-invalid', 'true');
  await expect(reps.nth(1)).toHaveValue('7');

  await weights.nth(1).fill('37.5');
  await expect
    .poll(() =>
      api
        .current()
        ?.data.activeSets.find((set) => set.workout_exercise_id === nextSlot.id)
    )
    .toMatchObject({ weight: 37.5, reps: 7, status: 'PLANNED' });
  await page.reload();
  await expect(headings).toHaveText(planOrder);
  await expect(weights.nth(1)).toHaveValue('37.5');
  await expect(reps.nth(1)).toHaveValue('7');
});

test('nút tăng tạ giữ số thập phân và lịch sử đúng mức', async ({
  page,
  context
}) => {
  const api = await mockTracker(context, { initial: workoutFixture() });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout');
  await page.getByRole('button', { name: /Push/ }).click();
  const weight = page.getByRole('spinbutton', {
    name: 'Khối lượng (kg) cho hiệp 1'
  });
  await weight.fill('5.53');
  await page.getByRole('button', { name: 'Tăng tạ 2.5 kg' }).click();
  await expect(weight).toHaveValue('8.03');
  await expect(page.getByText('8,03 kg · tốt nhất 8 rep')).toBeVisible();
  await expect.poll(() => api.current()?.data.activeSets[0]?.weight).toBe(8.03);
  await page.reload();
  await expect(weight).toHaveValue('8.03');
  await expect(page.getByText('8,03 kg · tốt nhất 8 rep')).toBeVisible();
});

test('cập nhật lịch sử từ Supabase khi đang sửa tạ', async ({
  page,
  context
}) => {
  const api = await mockTracker(context, { initial: workoutFixture() });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout');
  await page.getByRole('button', { name: /Push/ }).click();
  await expect.poll(() => api.current()?.data.activeSets.length).toBe(1);
  await expect(
    page.getByRole('status').filter({ hasText: 'Chờ đồng bộ…' })
  ).toBeHidden();

  const weight = page.getByRole('spinbutton', {
    name: 'Khối lượng (kg) cho hiệp 1'
  });
  await expect(page.getByText('Trước 50 kg × 8 rep')).toBeVisible();
  await weight.fill('');
  const remote = structuredClone(api.current()!);
  remote.data.setHistory.find((set) => set.session_id === 'history-8')!.reps =
    9;
  remote.data.setHistory.find((set) => set.session_id === 'history-5')!.reps =
    11;
  api.publish(remote);
  await page.clock.setFixedTime(new Date(fixedTime.getTime() + 31_000));
  await page.evaluate(() => {
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
  });

  await expect(page.getByText('Trước 50 kg × 9 rep')).toBeVisible();
  await expect(weight).toHaveValue('');
  await expect(page.getByText(/kg · tốt nhất/)).toBeHidden();
  await weight.fill('50');
  await expect(page.getByText('50 kg · tốt nhất 11 rep')).toBeVisible();
});

test('đếm hiệp đang tập cùng lịch sử trong tuần theo bài thực tế', async ({
  page,
  context
}) => {
  const initial = workoutFixture();
  initial.data.exercises.find((ex) => ex.id === fallbackId)!.primary_muscle =
    'Vai';
  const api = await mockTracker(context, { initial });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout');
  await page.getByRole('button', { name: /Push/ }).click();
  await page.getByRole('button', { name: /Máy bận/ }).click();
  await page
    .getByRole('button', { name: 'Hoàn thành hiệp 1', exact: true })
    .click();
  await expect
    .poll(() => api.current()?.data.activeSets[0]?.status)
    .toBe('COMPLETED');
  await page.goto('/progress');
  const region = page.getByRole('region', { name: 'Số hiệp theo nhóm cơ' });
  await expect(region.getByText('Tổng cộng 3 hiệp')).toBeVisible();
  await expect(
    region
      .locator('div')
      .filter({ has: page.getByText('Vai', { exact: true }) })
      .last()
  ).toContainText('2 hiệp');
  await expect(region.getByText('Ngực', { exact: true })).toBeVisible();
  await page.reload();
  await expect(region.getByText('Tổng cộng 3 hiệp')).toBeVisible();
  await region.getByRole('button', { name: 'Tuần trước' }).click();
  await expect(region.getByText('Tổng cộng 4 hiệp')).toBeVisible();
  await region.getByRole('button', { name: 'Tuần trước' }).click();
  await expect(region.getByText('Tuần này chưa ghi hiệp nào.')).toBeVisible();
});

test('hiện đủ các hiệp lần tập trước khi bắt đầu, đổi bài và tải lại', async ({
  page,
  context
}) => {
  const initial = workoutFixture();
  const sets = initial.data.setHistory;
  const first = sets.find((set) => set.session_id === 'history-8')!;
  first.weight = 20;
  first.reps = 5;
  sets.push(
    { ...first, id: 'third', set_number: 3, weight: 18, reps: 8 },
    { ...first, id: 'second', set_number: 2, weight: 18, reps: 6 }
  );
  sets.find((set) => set.exercise_id === fallbackId)!.weight = 0;
  const api = await mockTracker(context, { initial });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout');
  await page.getByRole('button', { name: /Push/ }).click();

  const previous = page.locator('p').filter({ hasText: 'Lần tập trước' });
  const original = '20 kg × 5 · 18 kg × 6 · 18 kg × 8';
  await expect(previous).toContainText(original);
  await expect(
    page.getByRole('spinbutton', { name: /Khối lượng/ })
  ).toHaveCount(1);
  await page.getByRole('spinbutton', { name: /Khối lượng/ }).fill('18');
  await expect(page.getByText('18 kg · tốt nhất 8 rep')).toBeVisible();
  await expect(previous).toContainText(original);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);

  await page.getByRole('button', { name: /Máy bận\? Đổi sang/ }).click();
  await expect(previous).toContainText('0 kg × 9');
  await expect(previous).not.toContainText(original);
  await expect
    .poll(() => api.current()?.data.activeSets[0]?.exercise_id)
    .toBe(fallbackId);
  await page.reload();
  await expect(previous).toContainText('0 kg × 9');
  await page.getByRole('button', { name: 'Về bài gốc' }).click();
  await expect(previous).toContainText(original);
});

test('điền lại số buổi trước cho đúng hiệp và bài thay thế', async ({
  page,
  context
}) => {
  const initial = workoutFixture();
  initial.data.setHistory.find(
    (set) => set.exercise_id === fallbackId
  )!.weight = 0;
  const api = await mockTracker(context, { initial });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout');
  await page.getByRole('button', { name: /Push/ }).click();

  const weight = page.getByRole('spinbutton', {
    name: 'Khối lượng (kg) cho hiệp 1'
  });
  const reps = page.getByRole('spinbutton', {
    name: 'Số lần (reps) cho hiệp 1'
  });
  const reuse = page.getByRole('button', {
    name: /Dùng số buổi trước cho hiệp 1/
  });
  const complete = page.getByRole('button', {
    name: 'Hoàn thành hiệp 1',
    exact: true
  });

  await weight.fill('');
  await reps.fill('1.5');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Giá trị này chưa được lưu' })
  ).toBeVisible();
  await expect(complete).toBeDisabled();
  await expect(reuse).toContainText('Trước 50 kg × 8 rep');
  await reuse.click();
  await expect(weight).toHaveValue('50');
  await expect(reps).toHaveValue('8');
  await expect(page.getByText('50 kg · tốt nhất 10 rep')).toBeVisible();
  await expect(complete).toBeEnabled();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Giá trị này chưa được lưu' })
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'Thêm Hiệp' }).click();
  await expect(
    page.getByRole('button', { name: /Dùng số buổi trước cho hiệp 2/ })
  ).toHaveCount(0);
  await page.getByRole('button', { name: /Máy bận\? Đổi sang/ }).click();
  await expect(reuse).toContainText('Trước 0 kg × 9 rep');
  await weight.fill('20');
  await reuse.click();
  await expect(weight).toHaveValue('0');
  await expect(reps).toHaveValue('9');
  await expect
    .poll(() => api.current()?.data.activeSets[0])
    .toMatchObject({ weight: 0, reps: 9, status: 'PLANNED' });
  await page.reload();
  await expect(weight).toHaveValue('0');
  await expect(reps).toHaveValue('9');
  await complete.click();
  await expect(reuse).toHaveCount(0);
  await expect(page.getByText('Trước 0 kg × 9 rep')).toBeVisible();
});

test('chỉ hiệp dự kiến mới có thể dùng lại số buổi trước', async ({
  page,
  context
}) => {
  const initial = workoutFixture();
  initial.data.activeSession = {
    id: 'in-progress',
    user_id: owner,
    workout_day_id: dayId,
    start_time: fixedTime.toISOString(),
    status: 'IN_PROGRESS',
    total_volume: 0,
    loaded_planned_exercises: [slotId]
  };
  initial.data.activeSets = [
    {
      id: 'skipped',
      session_id: 'in-progress',
      workout_exercise_id: slotId,
      set_number: 1,
      weight: 40,
      reps: 7,
      status: 'SKIPPED'
    }
  ];
  await mockTracker(context, { initial });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout');

  await expect(page.getByText('Trước 50 kg × 8 rep')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Dùng số buổi trước cho hiệp 1/ })
  ).toHaveCount(0);
  await expect(
    page.getByRole('spinbutton', { name: 'Khối lượng (kg) cho hiệp 1' })
  ).toHaveValue('40');
});

test('đọc được tên các nút biểu tượng và đổi thứ tự bài tập bằng bàn phím', async ({
  page,
  context
}) => {
  const initial = workoutFixture();
  const exercise = initial.data.exercises[0]!;
  exercise.is_custom = true;
  initial.data.workoutExercises.push({
    ...initial.data.workoutExercises[0]!,
    id: 'test-second-slot',
    exercise_id: fallbackId,
    fallback_exercise_id: undefined,
    order_index: 1
  });
  const api = await mockTracker(context, { initial });
  await page.goto('/workout/program');

  const moveUp = page.getByRole('button', { name: `Đưa ${exercise.name} lên` });
  const moveDown = page.getByRole('button', {
    name: `Đưa ${exercise.name} xuống`
  });
  await expect(moveUp).toBeDisabled();
  await expect(
    page.getByRole('button', { name: `Xóa ${exercise.name} khỏi ngày tập` })
  ).toBeVisible();
  await moveDown.press('Enter');
  await expect(moveUp).toBeEnabled();
  await expect
    .poll(
      () =>
        api.current()?.data.workoutExercises.find((slot) => slot.id === slotId)
          ?.order_index
    )
    .toBe(1);

  await page.getByRole('link', { name: 'Thư Viện', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Tìm kiếm bài tập' })
    .fill(exercise.name);
  await expect(
    page.getByRole('button', { name: `Xóa ${exercise.name} khỏi thư viện` })
  ).toBeVisible();
});

test('sao chép một ngày sang giáo án khác rồi chỉnh bản sao', async ({
  page,
  context
}) => {
  const initial = workoutFixture();
  initial.data.programs.push({
    ...initial.data.programs[0]!,
    id: 'target',
    name: 'Giáo án ở nhà'
  });
  const api = await mockTracker(context, { initial });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.clock.setFixedTime(fixedTime);
  await page.goto('/workout/program');

  const copyDay = page.getByRole('button', {
    name: 'Sao chép ngày',
    exact: true
  });
  const viewedPlan = page.getByLabel('Giáo án của bạn');
  await copyDay.click();
  await expect(page.getByLabel('Giáo án đích')).toHaveValue(programId);
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(viewedPlan).toHaveValue(programId);
  expect(api.current()?.data.workoutDays).toHaveLength(1);

  await copyDay.click();
  await page.getByLabel('Giáo án đích').selectOption('target');
  await page.getByLabel('Tên ngày tập').fill('Push ở nhà');
  await page.getByLabel('Thứ trong tuần').selectOption('5');
  await page.getByRole('button', { name: 'Lưu bản sao ngày' }).click();

  await expect(viewedPlan).toHaveValue('target');
  await expect(page.getByRole('heading', { name: 'Push ở nhà' })).toBeVisible();
  await expect(page.getByText('Thứ sáu', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Đẩy ngực trên với máy Smith', { exact: true })
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);

  await page.getByRole('button', { name: 'Sửa ngày', exact: true }).click();
  await page.getByLabel('Tên ngày tập').fill('Push ở nhà buổi sáng');
  await page.getByRole('button', { name: 'Lưu ngày tập' }).click();
  await expect
    .poll(() =>
      api.current()?.data.workoutDays.find((day) => day.program_id === 'target')
    )
    .toMatchObject({ name: 'Push ở nhà buổi sáng', day_of_week: 5 });
  expect(
    api.current()?.data.workoutDays.find((day) => day.id === dayId)
  ).toMatchObject({ name: 'Push', day_of_week: 3 });
  expect(api.current()?.data.activeProgramId).toBe(programId);

  await page.reload();
  await viewedPlan.selectOption('target');
  await expect(
    page.getByRole('heading', { name: 'Push ở nhà buổi sáng' })
  ).toBeVisible();
  await expect(
    page.getByText('Đẩy ngực trên với máy Smith', { exact: true })
  ).toBeVisible();
});

for (const width of [390, 320, 1280]) {
  test(`xem lịch sử theo mức tạ, đổi bài và lưu hiệp ở ${width}px`, async ({
    page,
    context
  }) => {
    const api = await mockTracker(context, { initial: workoutFixture() });
    await page.setViewportSize({ width, height: 844 });
    await page.clock.setFixedTime(fixedTime);
    await page.goto('/workout');
    const start = page.getByRole('button', { name: /Push/ });
    await expect(start).toBeVisible();
    await start.click();

    const weight = page.getByRole('spinbutton', {
      name: 'Khối lượng (kg) cho hiệp 1'
    });
    const reps = page.getByRole('spinbutton', {
      name: 'Số lần (reps) cho hiệp 1'
    });
    const apply = page.getByRole('button', { name: 'Áp dụng gợi ý' });
    const complete = page.getByRole('button', {
      name: 'Hoàn thành hiệp 1',
      exact: true
    });
    const changeExercise = page.getByRole('button', {
      name: /Máy bận\? Đổi sang/
    });
    const noOverflow = () =>
      expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
    await expect(page.getByText('Trước 50 kg × 8 rep')).toBeVisible();
    await expect(page.getByText('50 kg · tốt nhất 10 rep')).toBeVisible();
    await expect(weight).toHaveValue('50');
    await expect(reps).toHaveValue('8');
    await expect(apply).toBeVisible();

    await page.getByRole('button', { name: 'Thêm Hiệp' }).click();
    await page
      .getByRole('button', { name: 'Hoàn thành hiệp 2', exact: true })
      .click();
    await expect(apply).toBeHidden();
    await expect(changeExercise).toBeHidden();
    await page.getByRole('button', { name: 'Bỏ hoàn thành hiệp 2' }).click();
    await apply.click();
    await expect(reps).toHaveValue('9');

    await weight.fill('52.5');
    await expect(page.getByText('52,5 kg · tốt nhất 7 rep')).toBeVisible();
    await expect(complete).toBeEnabled();
    await weight.fill('');
    await expect(page.getByText(/kg · tốt nhất/).first()).toBeVisible();
    await expect(page.getByText('52,5 kg · tốt nhất 7 rep')).toBeHidden();
    await expect(complete).toBeDisabled();
    await weight.fill('-1');
    await expect(page.getByText('52,5 kg · tốt nhất 7 rep')).toBeHidden();
    await weight.fill('0');
    await reps.focus();
    await expect(weight).toHaveValue('0');
    await expect(page.getByText('0 kg · tốt nhất 6 rep')).toBeVisible();
    await weight.fill('50');
    await noOverflow();

    await changeExercise.click();
    await expect(
      page.getByRole('heading', { name: fallbackName })
    ).toBeVisible();
    await expect(page.getByText('Trước 35 kg × 9 rep')).toBeVisible();
    await expect(weight).toHaveValue('35');
    await expect(reps).toHaveValue('9');
    await weight.fill('37.5');
    await reps.fill('8');
    await noOverflow();
    await complete.click();
    await expect(apply).toBeHidden();
    await expect(page.getByRole('button', { name: /Đổi bài/ })).toBeHidden();

    await page.getByRole('button', { name: 'Kết Thúc Tập' }).click();
    await page.getByRole('button', { name: 'Kết thúc', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Tổng kết buổi tập' })
    ).toBeVisible();
    await expect
      .poll(() => api.current()?.data.setHistory.at(-1))
      .toMatchObject({
        exercise_id: fallbackId,
        weight: 37.5,
        reps: 8,
        status: 'COMPLETED'
      });
    await page.getByRole('button', { name: 'Xem Lịch Sử' }).click();
    await expect(page).toHaveURL(/\/history$/);
    await page.reload();
    await page
      .getByRole('button', { name: /Xem chi tiết/i })
      .first()
      .click();
    await expect(
      page.getByRole('heading', { name: fallbackName })
    ).toBeVisible();
    await expect(page.getByText(/37[.,]5/).first()).toBeVisible();
    await expect(page.getByText('8', { exact: true }).first()).toBeVisible();
  });
}

for (const width of [320, 1280]) {
  test(
    'ba tab tập luyện khớp URL và nút Quay lại ở ' + width + 'px',
    async ({ page, context }) => {
      await page.setViewportSize({ width, height: 844 });
      await mockTracker(context, { initial: workoutFixture() });
      const menu = page.getByRole('navigation', { name: 'Menu tập luyện' });
      const current = menu.locator('a[aria-current="page"]');
      const tabs = [
        ['/workout', 'Bắt Đầu'],
        ['/workout/program', 'Lịch Trình'],
        ['/workout/library', 'Thư Viện']
      ] as const;
      for (const [url, label] of tabs) {
        await page.goto(url);
        await expect(current).toHaveText([label]);
        await expect(current).toHaveCSS('text-decoration-line', 'underline');
        const boxes = await menu.getByRole('link').evaluateAll((links) =>
          links.map((link) => {
            const { width, height, top } = link.getBoundingClientRect();
            return {
              width,
              height,
              top,
              wrap: link.scrollWidth > link.clientWidth
            };
          })
        );
        expect(boxes).toHaveLength(3);
        for (const box of boxes) {
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.height).toBe(boxes[0]!.height);
          expect(Math.abs(box.width - boxes[0]!.width)).toBeLessThan(1);
          expect(box.top).toBe(boxes[0]!.top);
          expect(box.wrap).toBe(false);
        }
      }
      await menu.getByRole('link', { name: 'Bắt Đầu' }).click();
      await expect(page).toHaveURL('/workout');
      await expect(current).toHaveText(['Bắt Đầu']);
      await menu.getByRole('link', { name: 'Lịch Trình' }).click();
      await expect(page).toHaveURL('/workout/program');
      await expect(current).toHaveText(['Lịch Trình']);
      await page.goBack();
      await expect(page).toHaveURL('/workout');
      await expect(current).toHaveText(['Bắt Đầu']);
      await page.goBack();
      await expect(page).toHaveURL('/workout/library');
      await expect(current).toHaveText(['Thư Viện']);
    }
  );
}

test.describe('lọc thư viện bằng bàn phím và cảm ứng', () => {
  test.use({ hasTouch: true });
  test('chọn nhóm cơ và bỏ lọc mà vẫn giữ từ khóa', async ({
    page,
    context
  }) => {
    const initial = workoutFixture();
    initial.data.exercises.push(
      {
        ...initial.data.exercises[0]!,
        id: 'test-press',
        name: 'Aster đẩy ngực',
        primary_muscle: 'Ngực'
      },
      {
        ...initial.data.exercises[1]!,
        id: 'test-row',
        name: 'Aster kéo lưng',
        primary_muscle: 'Lưng'
      }
    );
    await mockTracker(context, { initial });
    await page.goto('/workout/library');
    const search = page.getByRole('textbox', { name: 'Tìm kiếm bài tập' });
    await search.fill('Aster');
    const filter = page.getByRole('combobox', { name: 'Nhóm cơ' });
    const chest = page.getByRole('heading', { name: 'Aster đẩy ngực' });
    const back = page.getByRole('heading', { name: 'Aster kéo lưng' });
    await expect(page.getByText('Nhóm cơ', { exact: true })).toBeVisible();
    await search.press('Tab');
    await expect(filter).toBeFocused();
    await expect(filter).toHaveCSS('outline-style', 'solid');
    await filter.press('Home');
    await filter.press('ArrowDown');
    await expect(filter).toHaveValue('chest');
    await expect(chest).toBeVisible();
    await expect(back).toBeHidden();
    await page.getByRole('button', { name: 'Chuyển sang giao diện tối' }).tap();
    await expect(filter).toHaveCSS('background-color', 'rgb(44, 42, 39)');
    await filter.tap();
    await expect(filter).toBeFocused();
    // Close Chromium's native popup before Playwright changes the selection.
    await page.keyboard.press('Escape');
    await filter.selectOption({ label: 'Lưng' });
    await expect(back).toBeVisible();
    await expect(chest).toBeHidden();
    await filter.selectOption({ label: 'Tất cả nhóm cơ' });
    await expect(search).toHaveValue('Aster');
    await expect(chest).toBeVisible();
    await expect(back).toBeVisible();
  });
});
