import { expect, test, type Page } from '@playwright/test';
import type { PersonalTrackerBackup } from '../../src/features/tracker/api/personal-tracker';
import type { WorkoutScheduleMode } from '../../src/features/tracker/model/types';
import { mockTracker, owner } from './tracker-fixture';

const fixedTime = new Date('2026-12-09T05:00:00Z');
const flags = { is_system: false, is_modified: true };
const names = ['Push', 'Pull', 'Chân'];

function overviewFixture(scheduleMode: WorkoutScheduleMode): PersonalTrackerBackup {
  return {
    app: 'PULSE', schema_version: 1, exported_at: fixedTime.toISOString(),
    data: {
      user: {
        id: owner, name: 'Người thử', soundEnabled: false, current_weight: 0, target_weight: 0,
        target_calories: 0, target_protein: 0, target_carbs: 0, target_fat: 0,
      },
      programs: [{ ...flags, id: 'program', name: 'Giáo án cá nhân', phase: '', description: '', schedule_mode: scheduleMode }],
      activeProgramId: 'program',
      workoutDays: names.map((name, i) => ({
        ...flags, id: 'day-' + i, program_id: 'program', name, day_of_week: [1, 3, 5][i]!,
        is_active: true, order_index: i, focus: '', notes: '',
      })),
      workoutExercises: names.map((_, i) => ({
        ...flags, id: 'slot-' + i, workout_day_id: 'day-' + i, exercise_id: 'exercise-' + i,
        order_index: 0, planned_sets: 1, rep_range_min: 8, rep_range_max: 10, rest_seconds: 0, notes: '',
      })),
      exercises: ['Đẩy ngực', 'Kéo lưng', 'Squat'].map((name, i) => ({
        ...flags, id: 'exercise-' + i, name, primary_muscle: 'Toàn thân', secondary_muscles: [], type: 'Machine',
      })),
      workoutHistory: [{
        id: 'friday', user_id: owner, workout_day_id: 'day-2', workout_day_name: 'Chân đã tập',
        start_time: '2026-12-04T05:00:00Z', end_time: '2026-12-04T05:10:00Z', status: 'COMPLETED', total_volume: 480,
      }],
      setHistory: [{
        id: 'friday-set', session_id: 'friday', workout_exercise_id: 'slot-2', set_number: 1, weight: 60, reps: 8, status: 'COMPLETED',
      }],
      workoutScheduleOverrides: [], nutritionPlan: { setup: null, days: {}, portions: [] },
      foods: [], mealTemplates: [], meals: [], mealItems: [], weightLogs: [], waterLogs: {},
      activeSession: null, activeSets: [], restTimerActive: false, restTimerSeconds: 0, restTimerEndsAt: null,
    },
  };
}

async function finishWorkout(page: Page) {
  await page.getByRole('spinbutton', { name: 'Khối lượng (kg) cho hiệp 1' }).fill('40');
  await page.getByRole('button', { name: 'Hoàn thành hiệp 1', exact: true }).click();
  await page.getByRole('button', { name: 'Kết Thúc Tập' }).click();
  await page.getByRole('button', { name: 'Lưu buổi tập' }).click();
}

test('xem trước, dời, hủy và tập bù một buổi theo thứ', async ({ context, page }) => {
  const api = await mockTracker(context, { initial: overviewFixture('weekly') });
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
  await schedule.getByLabel('Ngày tập mới').fill('2026-12-11');
  await expect(preview).toContainText('Push');
  await expect(preview).toContainText('Chân');
  expect(api.current()?.data.workoutScheduleOverrides).toEqual([]);
  await schedule.getByRole('button', { name: 'Xác nhận dời' }).click();
  await expect(edit).toBeHidden();
  await expect.poll(() => api.current()?.data.workoutScheduleOverrides).toEqual([
    { workout_day_id: 'day-0', from_date: '2026-12-07', to_date: '2026-12-11' },
  ]);
  await page.reload();
  await expect(upcoming.getByText('Đã dời', { exact: false })).toBeVisible();
  await upcoming.getByRole('button', { name: 'Hủy dời Push' }).click();
  await expect(edit).toBeVisible();
  await expect.poll(() => api.current()?.data.workoutScheduleOverrides).toEqual([]);

  await edit.click();
  await schedule.getByLabel('Ngày tập mới').fill('2026-12-09');
  await schedule.getByRole('button', { name: 'Xác nhận dời' }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await upcoming.getByRole('button', { name: 'Tập Push', exact: true }).click();
  await finishWorkout(page);
  await expect.poll(() => api.current()?.data.workoutHistory.at(-1)?.workout_day_id).toBe('day-0');
  await page.goto('/');
  await expect(schedule).toContainText('Buổi gần nhất đã hoàn thành');
  await expect(upcoming.getByRole('button', { name: 'Tập Push', exact: true })).toBeHidden();
  await expect(upcoming.getByRole('button', { name: 'Tập Pull', exact: true })).toBeVisible();
});

test('giữ buổi kế tiếp qua ngày nghỉ và chỉ tiến xoay vòng sau khi lưu', async ({ context, page }) => {
  const api = await mockTracker(context, { initial: overviewFixture('rotation') });
  await page.clock.setFixedTime(new Date('2026-12-08T05:00:00Z'));
  await page.goto('/');
  const schedule = page.getByRole('region', { name: 'Lịch tập' });
  const rotation = schedule.getByRole('region', { name: 'Thứ tự tập tiếp theo' });
  await expect(rotation.getByRole('listitem').first()).toContainText('Push');
  await expect(schedule.getByRole('button', { name: /Dời/ })).toHaveCount(0);
  await page.clock.setFixedTime(fixedTime);
  await page.reload();
  await expect(rotation.getByRole('listitem').first()).toContainText('Push');
  await page.getByRole('button', { name: 'Bắt Đầu Push', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Hoàn thành hiệp 1', exact: true })).toBeVisible();
  await page.goto('/');
  await expect(rotation.getByRole('listitem').first()).toContainText('Push');
  await expect(api.current()?.data.workoutHistory).toHaveLength(1);
  await page.getByRole('button', { name: 'Tiếp tục buổi tập', exact: true }).first().click();
  await finishWorkout(page);
  await expect.poll(() => api.current()?.data.workoutHistory.length).toBe(2);
  await page.goto('/');
  await expect(rotation.getByRole('listitem').first()).toContainText('Pull');
  expect(api.current()?.data.workoutScheduleOverrides).toEqual([]);
});
